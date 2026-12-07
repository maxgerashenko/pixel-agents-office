import { useEffect, useState, useSyncExternalStore } from 'react';

import { getHoneypot, honeypotFire, subscribeHoneypot } from '../office/engine/honeypot.js';

const BLINK_TICK_MS = 500;

/**
 * Label for the honeypot. Nothing until the first hit. Plain hits (scanner noise) only show a dim
 * tally; an alarm reads "ATTACK" in full red and blinks while the village burns.
 */
export function HoneypotLabel() {
  const state = useSyncExternalStore(subscribeHoneypot, getHoneypot);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), BLINK_TICK_MS);
    return () => clearInterval(id);
  }, []);

  if (!state || state.hits === 0) return null;
  const burning = honeypotFire(state, now) !== null;
  const last = burning ? (state.recent.find((h) => h.alarm) ?? state.recent[0]) : state.recent[0];
  const blinkOff = burning && Math.floor(now / BLINK_TICK_MS) % 2 === 1;

  return (
    <div
      className="absolute mobile-safe-top left-8 z-20 pixel-panel py-6 px-12 text-sm pointer-events-none"
      style={{
        color: 'var(--pixel-honeypot)',
        background: 'var(--pixel-honeypot-bg)',
        borderColor: 'var(--pixel-honeypot)',
        opacity: burning ? (blinkOff ? 0.55 : 1) : 0.6,
        maxWidth: '60%',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      }}
      role="status"
    >
      {burning ? 'HONEYPOT ATTACK' : 'HONEYPOT'} · {state.hits} {state.hits === 1 ? 'hit' : 'hits'}
      {state.alarms > 0 ? ` · ${state.alarms} ${state.alarms === 1 ? 'alarm' : 'alarms'}` : ''}
      {last ? ` · ${last.method} ${last.path}` : ''}
    </div>
  );
}
