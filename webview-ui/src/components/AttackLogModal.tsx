import { useEffect, useState, useSyncExternalStore } from 'react';

import { ATTACK_LOG_MODAL_Z_INDEX, ATTACK_LOG_REFRESH_MS } from '../constants.js';
import { getHoneypot, subscribeHoneypot } from '../office/engine/honeypot.js';
import { Modal } from './ui/Modal.js';

/** "12s ago", "4m ago", "3h ago". */
function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

/**
 * The data center's log of attacks: every probe the honeypot saw, newest first (the server sends
 * the most recent ones). Alarms are marked in red; `decoy` = a request to the decoy server, `app`
 * = one the real app refused.
 */
export function AttackLogModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const state = useSyncExternalStore(subscribeHoneypot, getHoneypot);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!isOpen) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), ATTACK_LOG_REFRESH_MS);
    return () => window.clearInterval(id);
  }, [isOpen]);

  const hits = state?.recent ?? [];
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Data center log${state ? ` (${state.hits} ${state.hits === 1 ? 'hit' : 'hits'}, ${state.alarms} ${state.alarms === 1 ? 'alarm' : 'alarms'})` : ''}`}
      zIndex={ATTACK_LOG_MODAL_Z_INDEX}
      className="min-w-[min(720px,100%)]!"
    >
      <div className="flex flex-col gap-[6px] px-4 pb-4" data-testid="attack-log">
        {!state && (
          <span className="text-xs text-text-muted">
            No honeypot is running, so nothing is being logged. Start the server with
            PIXEL_AGENTS_HONEYPOT_PORT to watch for probes.
          </span>
        )}
        {state && hits.length === 0 && (
          <span className="text-xs text-text-muted">No attacks yet. All quiet.</span>
        )}
        {hits.map((h, i) => (
          <div
            key={i}
            className="flex items-baseline gap-[10px] text-xs"
            style={h.alarm ? { color: 'var(--pixel-honeypot)' } : undefined}
          >
            <span className="w-[64px] shrink-0 text-text-muted">
              {ago(now - (state?.receivedAt ?? now) + h.ageMs)}
            </span>
            <span className="w-[48px] shrink-0">{h.method}</span>
            <span className="min-w-0 flex-1 break-all">{h.path}</span>
            <span className="shrink-0 text-text-muted">{h.source}</span>
            <span className="shrink-0 text-text-muted">{h.origin}</span>
            {h.alarm && <span className="shrink-0">ALARM</span>}
          </div>
        ))}
      </div>
    </Modal>
  );
}
