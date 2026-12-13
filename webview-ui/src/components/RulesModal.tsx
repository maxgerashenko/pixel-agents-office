import { useState } from 'react';

import { RULES_MODAL_Z_INDEX } from '../constants.js';
import { RULES_TIERS, type RulesEntry, type RulesTier, type RulesTierId } from './rulesView.js';
import { Modal } from './ui/Modal.js';

type Design = 'rack' | 'bios' | 'map';

const DESIGNS: readonly { id: Design; label: string }[] = [
  { id: 'rack', label: '1 Rack' },
  { id: 'bios', label: '2 BIOS' },
  { id: 'map', label: '3 Map' },
];

/** What each tier means, in a few words. */
const TIER_HINT: Record<RulesTierId, string> = {
  short: 'volatile',
  mid: 'working set',
  long: 'read-only',
};

const SAMPLE_NOTICE = 'SAMPLE DATA: not wired to real files';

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

/** What is inside the picked entry, as a list: its rules, skills, roles, flows, specs or log lines. */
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

/** Design 1: the front of a server rack, three units, a readout on the right. */
function RackView({ picked, onPick }: { picked: Picked; onPick: (p: Picked) => void }) {
  return (
    <div className="flex gap-[10px]" data-testid="rules-design-rack">
      <div className="flex min-w-0 flex-[3] flex-col gap-[8px]">
        {RULES_TIERS.map((tier) => (
          <div key={tier.id} className="border-2 border-border bg-bg-dark p-4">
            <div className="mb-[6px] flex items-center gap-[8px] text-xs text-text-muted">
              <Led id={tier.id} />
              <span className="text-text">{tier.title.toUpperCase()}</span>
              <span>{TIER_HINT[tier.id]}</span>
            </div>
            <div className="grid grid-cols-2 gap-[6px]">
              {tier.entries.map((entry) => {
                const on = picked.entry === entry;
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
      <div className="flex min-w-0 flex-[2] flex-col gap-[8px] border-2 border-border bg-bg-dark p-6 text-sm">
        <span className="text-xs text-text-muted">READOUT</span>
        <span className="break-all text-accent-bright">&gt; {picked.entry.name}</span>
        <span>{picked.tier.title}</span>
        <span className="text-text-muted">{picked.entry.size}</span>
        <span className="text-base">{picked.entry.note}</span>
        <ItemList entry={picked.entry} />
        <span className="mt-auto text-xs text-text-muted">{SAMPLE_NOTICE}</span>
      </div>
    </div>
  );
}

/** Design 2: a BIOS setup screen, one tier per tab, rows with dot leaders and a help pane. */
function BiosView({ picked, onPick }: { picked: Picked; onPick: (p: Picked) => void }) {
  const [tierId, setTierId] = useState<RulesTierId>(picked.tier.id);
  const tier = RULES_TIERS.find((t) => t.id === tierId) ?? RULES_TIERS[0];
  const shown = tier.entries.includes(picked.entry) ? picked.entry : tier.entries[0];
  return (
    <div className="flex flex-col gap-[8px]" data-testid="rules-design-bios">
      <div className="flex gap-[6px]">
        {RULES_TIERS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTierId(t.id)}
            className={`min-h-[64px] flex-1 border-2 cursor-pointer text-base text-text ${t.id === tierId ? 'border-accent-bright bg-active-bg' : 'border-border bg-bg-dark'}`}
          >
            <span className="block">{t.title.toUpperCase()}</span>
            <span className="block text-xs text-text-muted">{TIER_HINT[t.id]}</span>
          </button>
        ))}
      </div>
      <div className="flex gap-[10px]">
        <div className="flex min-w-0 flex-[3] flex-col border-2 border-border bg-bg-dark">
          {tier.entries.map((entry) => {
            const on = entry === shown;
            return (
              <button
                key={entry.name}
                type="button"
                onClick={() => onPick({ tier, entry })}
                className={`flex min-h-[48px] items-baseline gap-[6px] border-0 px-6 py-4 text-left cursor-pointer text-sm ${on ? 'bg-accent text-text' : 'bg-transparent text-text'}`}
              >
                <span className="shrink-0">{entry.name}</span>
                <span className="min-w-0 flex-1 overflow-hidden whitespace-nowrap text-text-muted">
                  ..........................................................
                </span>
                <span className="shrink-0">{entry.size}</span>
              </button>
            );
          })}
        </div>
        <div className="flex min-w-0 flex-[2] flex-col gap-[8px] border-2 border-border bg-bg-dark p-6">
          <span className="text-xs text-text-muted">HELP</span>
          <span className="text-base">{shown.note}</span>
          <ItemList entry={shown} />
          <span className="mt-auto text-xs text-text-muted">SAMPLE VALUES</span>
        </div>
      </div>
    </div>
  );
}

/** Design 3: a memory map, three bands of blocks, a detail strip along the bottom. */
function MapView({ picked, onPick }: { picked: Picked; onPick: (p: Picked) => void }) {
  return (
    <div className="flex flex-col gap-[8px]" data-testid="rules-design-map">
      {RULES_TIERS.map((tier, i) => (
        <div key={tier.id} className="flex items-stretch gap-[6px]">
          <div className="flex w-[84px] shrink-0 flex-col justify-center border-2 border-border bg-bg-dark px-4 text-xs">
            <span className="text-text-muted">0x{(i * 64).toString(16).padStart(2, '0')}</span>
            <span>{tier.title.split(' ')[0].toUpperCase()}</span>
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap gap-[6px]">
            {tier.entries.map((entry) => {
              const on = picked.entry === entry;
              return (
                <button
                  key={entry.name}
                  type="button"
                  onClick={() => onPick({ tier, entry })}
                  className={`min-h-[56px] min-w-[120px] flex-1 border-2 px-6 text-left cursor-pointer text-sm text-text ${TILE_TONE[tier.id]} ${on ? 'border-accent-bright' : 'border-border'}`}
                  style={
                    tier.id === 'short' && on
                      ? { animation: 'rules-led 1.2s steps(2, jump-none) infinite' }
                      : undefined
                  }
                >
                  <span className="block break-all">{entry.name}</span>
                  <span className="block text-xs text-text-muted">{entry.size}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <div className="border-2 border-border bg-bg-dark p-6 text-sm">
        <span className="text-accent-bright">&gt; {picked.entry.name}</span>{' '}
        <span className="text-text-muted">
          {picked.entry.size} · {picked.tier.title.toLowerCase()}
        </span>
        <div className="text-base">{picked.entry.note}</div>
        <ItemList entry={picked.entry} />
        <div className="text-xs text-text-muted">{SAMPLE_NOTICE}</div>
      </div>
    </div>
  );
}

/**
 * The data center's rules view: the three memory tiers (short, mid, long term) as a computer
 * view. Three designs to pick between while the look is settled; the entries are sample data
 * (see rulesView.ts).
 */
export function RulesModal({
  isOpen,
  onClose,
  initialDesign = 'rack',
}: {
  isOpen: boolean;
  onClose: () => void;
  initialDesign?: Design;
}) {
  const [design, setDesign] = useState<Design>(initialDesign);
  const [picked, setPicked] = useState<Picked>({
    tier: RULES_TIERS[2],
    entry: RULES_TIERS[2].entries[0],
  });
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="DATA CENTER ALPHA · rules"
      zIndex={RULES_MODAL_Z_INDEX}
      className="min-w-[min(760px,100%)]!"
    >
      <div className="flex flex-col gap-[8px] px-4 pb-4" data-testid="rules-view">
        <div className="flex gap-[6px]">
          {DESIGNS.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDesign(d.id)}
              className={`min-h-[36px] border-2 px-6 cursor-pointer text-xs text-text ${d.id === design ? 'border-accent-bright bg-active-bg' : 'border-border bg-bg-dark'}`}
            >
              {d.label}
            </button>
          ))}
        </div>
        {design === 'rack' && <RackView picked={picked} onPick={setPicked} />}
        {design === 'bios' && <BiosView picked={picked} onPick={setPicked} />}
        {design === 'map' && <MapView picked={picked} onPick={setPicked} />}
      </div>
    </Modal>
  );
}
