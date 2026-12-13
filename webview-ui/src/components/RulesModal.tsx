import { useState } from 'react';

import { RULES_MODAL_Z_INDEX } from '../constants.js';
import { RULES_TIERS, type RulesTier, type RulesTierId, tierFill } from './rulesView.js';
import { Modal } from './ui/Modal.js';

function Drive({ tier, open, onToggle }: { tier: RulesTier; open: boolean; onToggle: () => void }) {
  return (
    <div className="border-2 border-border bg-bg-dark" data-testid={`rules-tier-${tier.id}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-[10px] px-6 py-4 text-left cursor-pointer bg-transparent border-0 text-text"
      >
        <span className="w-[78px] shrink-0 text-accent-bright">{tier.drive}</span>
        <span className="w-[100px] shrink-0">{tier.title}</span>
        <span className="h-[10px] flex-1 border-2 border-border bg-bg">
          <span
            className="block h-full bg-accent"
            style={{ width: `${Math.round(tierFill(tier) * 100)}%` }}
          />
        </span>
        <span className="w-[60px] shrink-0 text-right text-xs text-text-muted">
          {tier.entries.length}/{tier.capacity}
        </span>
        <span className="w-[16px] shrink-0 text-text-muted">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="flex flex-col gap-[2px] border-t-2 border-border px-6 py-4 text-xs">
          {tier.entries.map((e) => (
            <div key={e.name} className="flex items-baseline gap-[10px]">
              <span className="w-[210px] shrink-0 break-all">{e.name}</span>
              <span className="w-[70px] shrink-0 text-text-muted">{e.size}</span>
              <span className="min-w-0 flex-1 text-text-muted">{e.note}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * The data center's rules view, laid out like a computer's storage: the three memory tiers (short
 * term = RAM, mid term = SSD, long term = archive) as drives with a fill bar; tap one to list what
 * is in it. The entries are sample data for now (see rulesView.ts).
 */
export function RulesModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [open, setOpen] = useState<Record<RulesTierId, boolean>>({
    short: true,
    mid: true,
    long: true,
  });
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="DATA CENTER ALPHA · rules"
      zIndex={RULES_MODAL_Z_INDEX}
      className="min-w-[min(720px,100%)]!"
    >
      <div className="flex flex-col gap-[8px] px-4 pb-4" data-testid="rules-view">
        <div className="flex items-center justify-between text-xs text-text-muted">
          <span>memory.sys</span>
          <span>sample data</span>
        </div>
        {RULES_TIERS.map((tier) => (
          <Drive
            key={tier.id}
            tier={tier}
            open={open[tier.id]}
            onToggle={() => setOpen((o) => ({ ...o, [tier.id]: !o[tier.id] }))}
          />
        ))}
      </div>
    </Modal>
  );
}
