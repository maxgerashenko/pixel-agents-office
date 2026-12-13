import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import type { AgentStateStore } from './agentStateStore.js';
import {
  RULES_CONFIG_FILE,
  RULES_DEFAULT_TIERS,
  RULES_MAX_ENTRIES_PER_TIER,
  RULES_MAX_FILE_BYTES,
  RULES_MAX_ITEMS,
  RULES_POLL_ENV,
  RULES_POLL_INTERVAL_MS,
  RULES_ROOT_CANDIDATES,
  RULES_ROOT_ENV,
} from './constants.js';

export type RulesTierId = 'short' | 'mid' | 'long';
const TIER_IDS: readonly RulesTierId[] = ['short', 'mid', 'long'];

/** One entry of a tier (the `RulesEntry` wire shape). */
export interface RulesEntry {
  name: string;
  size: string;
  note: string;
  items: string[];
}

/** The `rulesUpdate` wire shape: `found` is false when no rules folder could be read. */
export interface RulesSnapshot {
  found: boolean;
  tiers: { id: RulesTierId; entries: RulesEntry[] }[];
}

/** Pure: a size the way a computer lists it. */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Pure: the headings of a markdown file, in order (fenced code is skipped). */
export function markdownItems(text: string): string[] {
  const out: string[] = [];
  let fenced = false;
  for (const line of text.split('\n')) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (fenced) continue;
    const m = /^#{1,3}\s+(.+?)\s*#*\s*$/.exec(line);
    if (m) out.push(m[1]);
  }
  return out;
}

/** Pure: the non-blank lines of a log, whole (capped at the newest RULES_MAX_ITEMS). */
export function logItems(text: string): string[] {
  const lines = text.split('\n').filter((l) => l.trim() !== '');
  return lines.slice(-RULES_MAX_ITEMS);
}

/** Pure: the one-line note of a markdown file: its first heading, else its first line. */
export function firstNote(text: string): string {
  const head = markdownItems(text)[0];
  if (head) return head;
  return (
    text
      .split('\n')
      .find((l) => l.trim() !== '')
      ?.trim()
      .slice(0, 120) ?? ''
  );
}

function readCapped(file: string): string | null {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile()) return null;
    const fd = fs.openSync(file, 'r');
    try {
      const len = Math.min(stat.size, RULES_MAX_FILE_BYTES);
      const buf = Buffer.alloc(len);
      // A big log keeps its newest bytes: the head of it is the oldest news.
      fs.readSync(fd, buf, 0, len, Math.max(0, stat.size - len));
      return buf.toString('utf8');
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return null;
  }
}

function fileEntry(root: string, rel: string): RulesEntry | null {
  const abs = path.join(root, rel);
  const text = readCapped(abs);
  if (text === null) return null;
  const size = formatSize(fs.statSync(abs).size);
  const isMd = /\.md$/i.test(rel);
  const items = isMd ? markdownItems(text) : logItems(text);
  return {
    name: rel,
    size,
    note: isMd ? firstNote(text) : `Last ${items.length} lines`,
    items: items.length > 0 ? items : ['(empty)'],
  };
}

function dirEntry(root: string, rel: string): RulesEntry | null {
  const abs = path.join(root, rel);
  let names: string[];
  try {
    names = fs
      .readdirSync(abs, { withFileTypes: true })
      .filter((d) => !d.name.startsWith('.') || d.isFile())
      .map((d) => (d.isDirectory() ? `${d.name}/` : d.name))
      .sort();
  } catch {
    return null;
  }
  if (names.length === 0) return null;
  return {
    name: rel.endsWith('/') ? rel : `${rel}/`,
    size: `${names.length} items`,
    note: 'Folder contents',
    items: names.slice(0, RULES_MAX_ITEMS),
  };
}

/** Pure-ish: the entries one pattern names: a file, a folder (trailing slash), or `dir/*.ext`. */
export function entriesForPattern(root: string, pattern: string): RulesEntry[] {
  if (pattern.includes('..') || path.isAbsolute(pattern)) return [];
  if (pattern.endsWith('/')) {
    const e = dirEntry(root, pattern);
    return e ? [e] : [];
  }
  const star = /^(.*)\/\*(\.[A-Za-z0-9]+)$/.exec(pattern);
  if (star) {
    try {
      return fs
        .readdirSync(path.join(root, star[1]))
        .filter((n) => n.endsWith(star[2]))
        .sort()
        .map((n) => fileEntry(root, `${star[1]}/${n}`))
        .filter((e): e is RulesEntry => e !== null);
    } catch {
      return [];
    }
  }
  const e = fileEntry(root, pattern);
  return e ? [e] : [];
}

/** The tier map: the root's own config file when it parses, else the built-in default. */
export function loadTierConfig(root: string): Record<RulesTierId, string[]> {
  const out: Record<RulesTierId, string[]> = {
    short: [...RULES_DEFAULT_TIERS.short],
    mid: [...RULES_DEFAULT_TIERS.mid],
    long: [...RULES_DEFAULT_TIERS.long],
  };
  const raw = readCapped(path.join(root, RULES_CONFIG_FILE));
  if (raw === null) return out;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    for (const id of TIER_IDS) {
      const list = parsed[id];
      if (Array.isArray(list) && list.every((p) => typeof p === 'string')) {
        out[id] = list as string[];
      }
    }
  } catch {
    // A broken config keeps the defaults.
  }
  return out;
}

/** Where the rules live: the env var, else the first candidate folder that exists. */
export function findRulesRoot(
  env: NodeJS.ProcessEnv = process.env,
  home = os.homedir(),
): string | null {
  const named = env[RULES_ROOT_ENV];
  const candidates = named ? [named] : RULES_ROOT_CANDIDATES.map((c) => path.join(home, c));
  for (const c of candidates) {
    try {
      if (fs.statSync(c).isDirectory()) return c;
    } catch {
      // try the next
    }
  }
  return null;
}

/** Reads the three tiers from a rules folder. */
export function readRules(root: string | null): RulesSnapshot {
  if (!root) return { found: false, tiers: [] };
  const config = loadTierConfig(root);
  const tiers = TIER_IDS.map((id) => {
    const seen = new Set<string>();
    const entries: RulesEntry[] = [];
    for (const pattern of config[id]) {
      for (const e of entriesForPattern(root, pattern)) {
        if (seen.has(e.name)) continue;
        seen.add(e.name);
        entries.push(e);
      }
    }
    return { id, entries: entries.slice(0, RULES_MAX_ENTRIES_PER_TIER) };
  });
  return { found: tiers.some((t) => t.entries.length > 0), tiers };
}

export interface RulesTrackerOptions {
  root?: string | null;
  intervalMs?: number;
}

/**
 * Keeps the data center's rules fresh while at least one page is open, and broadcasts
 * `rulesUpdate` when they changed. Read-only: it only ever reads files under the rules folder.
 */
export class RulesTracker {
  private latest: RulesSnapshot = { found: false, tiers: [] };
  private timer: NodeJS.Timeout | null = null;
  private viewers = 0;
  private disposed = false;
  private readonly intervalMs: number;
  private readonly fixedRoot: string | null | undefined;

  constructor(
    private readonly store: AgentStateStore,
    opts: RulesTrackerOptions = {},
  ) {
    this.fixedRoot = opts.root;
    this.intervalMs = opts.intervalMs ?? RULES_POLL_INTERVAL_MS;
  }

  currentMessage(): Record<string, unknown> {
    return { type: 'rulesUpdate', ...this.latest };
  }

  addViewer(): () => void {
    if (this.disposed) return () => {};
    this.viewers++;
    if (this.viewers === 1) this.schedule(0);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.viewers--;
      if (this.viewers === 0 && this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
    };
  }

  dispose(): void {
    this.disposed = true;
    this.viewers = 0;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule(ms: number): void {
    if (process.env[RULES_POLL_ENV] === '0') return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.poll();
    }, ms);
  }

  poll(): void {
    if (this.disposed) return;
    try {
      const root = this.fixedRoot !== undefined ? this.fixedRoot : findRulesRoot();
      const next = readRules(root);
      if (JSON.stringify(next) !== JSON.stringify(this.latest)) {
        this.latest = next;
        this.store.broadcast(this.currentMessage());
      }
    } catch (err) {
      console.warn('[Rules] read failed:', err);
    } finally {
      if (!this.disposed && this.viewers > 0) this.schedule(this.intervalMs);
    }
  }
}
