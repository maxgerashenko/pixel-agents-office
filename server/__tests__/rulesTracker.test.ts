import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { AgentStateStore } from '../src/agentStateStore.js';
import {
  entriesForPattern,
  findRulesRoot,
  formatSize,
  logItems,
  markdownItems,
  readRules,
  RulesTracker,
} from '../src/rulesTracker.js';

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-'));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

function write(rel: string, text: string): void {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

describe('rules parsing', () => {
  it('lists markdown headings and skips fenced code', () => {
    expect(markdownItems('# A\ntext\n```\n# not\n```\n## B\n')).toEqual(['A', 'B']);
  });
  it('keeps every non-blank log line', () => {
    expect(logItems('a\n\nb\n')).toEqual(['a', 'b']);
  });
  it('formats sizes', () => {
    expect(formatSize(300)).toBe('300 B');
    expect(formatSize(4096)).toBe('4 KB');
  });
});

describe('readRules', () => {
  it('is not found without a folder', () => {
    expect(readRules(null)).toEqual({ found: false, tiers: [] });
  });

  it('maps files into the tiers by the default config, full item lists', () => {
    write('CLAUDE.md', '# Rules\n## One\n## Two\n');
    write('plan/DECISIONS.md', '# Decisions\n');
    write('plan/feature-a.md', '# Feature A\n');
    write('.claude/skills/x.md', 'x');
    write('.tmp/session.log', 'l1\nl2\nl3\n');
    const snap = readRules(root);
    expect(snap.found).toBe(true);
    const long = snap.tiers.find((t) => t.id === 'long')!;
    expect(long.entries.find((e) => e.name === 'CLAUDE.md')?.items).toEqual([
      'Rules',
      'One',
      'Two',
    ]);
    expect(long.entries.find((e) => e.name === '.claude/skills/')?.items).toEqual(['x.md']);
    const mid = snap.tiers.find((t) => t.id === 'mid')!;
    expect(mid.entries.map((e) => e.name)).toEqual(['plan/DECISIONS.md', 'plan/feature-a.md']);
    expect(snap.tiers.find((t) => t.id === 'short')!.entries[0].items).toEqual(['session.log']);
  });

  it('honours the root config file and refuses paths that leave the root', () => {
    write('a.md', '# A\n');
    write('.pixel-agents/rules-tiers.json', JSON.stringify({ long: ['a.md', '../x.md'] }));
    const long = readRules(root).tiers.find((t) => t.id === 'long')!;
    expect(long.entries.map((e) => e.name)).toEqual(['a.md']);
    expect(entriesForPattern(root, '../x.md')).toEqual([]);
  });
});

describe('findRulesRoot and RulesTracker', () => {
  it('prefers the env var, else a candidate under home', () => {
    expect(findRulesRoot({ PIXEL_AGENTS_RULES_ROOT: root } as NodeJS.ProcessEnv)).toBe(root);
    expect(findRulesRoot({} as NodeJS.ProcessEnv, root)).toBeNull();
    fs.mkdirSync(path.join(root, 'prototypeRAG'));
    expect(findRulesRoot({} as NodeJS.ProcessEnv, root)).toBe(path.join(root, 'prototypeRAG'));
  });

  it('broadcasts rulesUpdate once when the rules change', () => {
    write('CLAUDE.md', '# R\n');
    const sent: Record<string, unknown>[] = [];
    const store = {
      broadcast: (m: Record<string, unknown>) => sent.push(m),
    } as unknown as AgentStateStore;
    const t = new RulesTracker(store, { root });
    t.poll();
    t.poll();
    expect(sent).toHaveLength(1);
    expect(sent[0].type).toBe('rulesUpdate');
    write('CLAUDE.md', '# R\n## More\n');
    t.poll();
    expect(sent).toHaveLength(2);
    t.dispose();
  });
});
