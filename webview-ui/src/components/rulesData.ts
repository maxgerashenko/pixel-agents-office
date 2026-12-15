import { RULES_TIERS, type RulesEntry, type RulesTier, type RulesTierId } from './rulesView.js';

/** What the data center's rules popup shows: the live rules from the server, else the sample. */
export interface RulesData {
  tiers: readonly RulesTier[];
  /** True while the entries are the built-in sample (no rules folder was found). */
  sample: boolean;
}

const SAMPLE: RulesData = { tiers: RULES_TIERS, sample: true };

let current: RulesData = SAMPLE;
const listeners = new Set<() => void>();

function isEntry(v: unknown): v is RulesEntry {
  const e = v as Partial<RulesEntry> | null;
  return (
    !!e &&
    typeof e.name === 'string' &&
    typeof e.size === 'string' &&
    typeof e.note === 'string' &&
    Array.isArray(e.items) &&
    e.items.every((i) => typeof i === 'string')
  );
}

/** Pure: the popup's data out of a `rulesUpdate` message; the sample when nothing was found. */
export function rulesDataFromUpdate(msg: { found?: unknown; tiers?: unknown }): RulesData {
  if (msg.found !== true || !Array.isArray(msg.tiers)) return SAMPLE;
  const tiers = RULES_TIERS.map((meta) => {
    const live = (msg.tiers as { id?: RulesTierId; entries?: unknown }[]).find(
      (t) => t.id === meta.id,
    );
    const entries = Array.isArray(live?.entries) ? live.entries.filter(isEntry) : [];
    return { ...meta, entries, capacity: Math.max(meta.capacity, entries.length) };
  });
  return { tiers, sample: false };
}

export function setRulesUpdate(msg: { found?: unknown; tiers?: unknown }): void {
  current = rulesDataFromUpdate(msg);
  for (const l of listeners) l();
}

export function getRulesData(): RulesData {
  return current;
}

export function subscribeRules(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
