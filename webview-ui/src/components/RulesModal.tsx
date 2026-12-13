import { useState, useSyncExternalStore } from 'react';

import { RULES_MODAL_Z_INDEX } from '../constants.js';
import { getRulesData, subscribeRules } from './rulesData.js';
import { type RulesEntry, type RulesTier, type RulesTierId } from './rulesView.js';
import { Modal } from './ui/Modal.js';

/** What each tier means, in a few words. */
const TIER_HINT: Record<RulesTierId, string> = {
  short: 'volatile',
  mid: 'working set',
  long: 'read-only',
};

const SAMPLE_NOTICE = 'SAMPLE DATA: no rules folder found';
const LIVE_NOTICE = 'LIVE: read from the rules folder';

interface Picked {
  tier: RulesTier;
  entry: RulesEntry;
}

/** The glyph of a tier's slot: a RAM chip, a drive sled, a tape reel. */
function Glyph({ id }: { id: RulesTierId }) {
  if (id === 'short') {
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <path
          d="M2 6h16v8H2z M5 14v3 M9 14v3 M13 14v3 M17 14v3"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
      </svg>
    );
  }
  if (id === 'mid') {
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <path
          d="M2 4h16v12H2z M2 12h16 M13 14h3"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
      </svg>
    );
  }
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="10" cy="10" r="2" fill="currentColor" />
    </svg>
  );
}

/** The tile tone steps down from hot to cold, so a tier reads without its label. */
const TILE_TONE: Record<RulesTierId, string> = {
  short: 'bg-active-bg',
  mid: 'bg-btn-bg',
  long: 'bg-bg-dark',
};

const LED_TONE: Record<RulesTierId, string> = {
  short: 'bg-accent-bright',
  mid: 'bg-accent',
  long: 'bg-text-muted',
};

function Led({ id }: { id: RulesTierId }) {
  return (
    <span
      className={`inline-block h-[8px] w-[8px] shrink-0 ${LED_TONE[id]}`}
      style={
        id === 'short' ? { animation: 'rules-led 1.2s steps(2, jump-none) infinite' } : undefined
      }
    />
  );
}

/** What is inside the picked entry, as a full list (the readout scrolls when it is long): its rules, skills, roles, flows, specs or log lines. */
function ItemList({ entry }: { entry: RulesEntry }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-[2px] p-0 text-sm" data-testid="rules-items">
      {entry.items.map((item) => (
        <li key={item} className="flex gap-[6px] break-all">
          <span className="text-text-muted">-</span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** The front of a server rack, three units, and a readout on the right; both columns scroll. */
function RackView({
  tiers,
  sample,
  picked,
  onPick,
}: {
  tiers: readonly RulesTier[];
  sample: boolean;
  picked: Picked | null;
  onPick: (p: Picked) => void;
}) {
  return (
    <div
      className="flex max-h-[calc(100vh-170px)] min-h-0 gap-[10px]"
      data-testid="rules-design-rack"
    >
      <div className="flex min-h-0 min-w-0 flex-[3] flex-col gap-[8px] overflow-y-auto">
        {tiers.map((tier) => (
          <div key={tier.id} className="border-2 border-border bg-bg-dark p-4">
            <div className="mb-[6px] flex items-center gap-[8px] text-xs text-text-muted">
              <Led id={tier.id} />
              <span className="text-text">{tier.title.toUpperCase()}</span>
              <span>{TIER_HINT[tier.id]}</span>
            </div>
            <div className="grid grid-cols-2 gap-[6px]">
              {tier.entries.map((entry) => {
                const on = picked?.entry.name === entry.name;
                return (
                  <button
                    key={entry.name}
                    type="button"
                    onClick={() => onPick({ tier, entry })}
                    className={`flex min-h-[56px] items-center gap-[8px] border-2 px-6 text-left cursor-pointer text-text ${TILE_TONE[tier.id]} ${on ? 'border-accent-bright' : 'border-border'}`}
                  >
                    <Glyph id={tier.id} />
                    <span className="min-w-0 flex-1">
                      <span className="block break-all text-sm leading-[20px]">{entry.name}</span>
                      <span className="block text-xs text-text-muted">{entry.size}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="flex min-h-0 min-w-0 flex-[2] flex-col gap-[8px] overflow-y-auto border-2 border-border bg-bg-dark p-6 text-sm">
        <span className="text-xs text-text-muted">READOUT</span>
        {picked && (
          <>
            <span className="break-all text-accent-bright">&gt; {picked.entry.name}</span>
            <span>{picked.tier.title}</span>
            <span className="text-text-muted">{picked.entry.size}</span>
            <span className="text-base">{picked.entry.note}</span>
            <ItemList entry={picked.entry} />
          </>
        )}
        <span className="mt-auto text-xs text-text-muted">
          {sample ? SAMPLE_NOTICE : LIVE_NOTICE}
        </span>
      </div>
    </div>
  );
}

/** The data center's rules view: the three memory tiers (short, mid, long term) as a server rack. The entries are sample data (see rulesView.ts). */
export function RulesModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { tiers, sample } = useSyncExternalStore(subscribeRules, getRulesData);
  const [pickedName, setPickedName] = useState<string | null>(null);
  // The pick follows the live data by name, so a refresh keeps it; else the first entry shown.
  const all: Picked[] = tiers.flatMap((tier) => tier.entries.map((entry) => ({ tier, entry })));
  const picked =
    all.find((p) => p.entry.name === pickedName) ??
    all.find((p) => p.tier.id === 'long') ??
    all[0] ??
    null;
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="DATA CENTER ALPHA · rules"
      zIndex={RULES_MODAL_Z_INDEX}
      className="min-w-[min(760px,100%)]!"
    >
      <div className="flex flex-col gap-[8px] px-4 pb-4" data-testid="rules-view">
        <RackView
          tiers={tiers}
          sample={sample}
          picked={picked}
          onPick={(p) => setPickedName(p.entry.name)}
        />
      </div>
    </Modal>
  );
}
