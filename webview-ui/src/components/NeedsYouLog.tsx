import { useEffect, useState } from 'react';

import type { NeedsYouEntry } from './needsYou.js';
import { formatWait } from './needsYou.js';

interface NeedsYouLogProps {
  /** Agents with an open permission prompt; nothing renders when empty. */
  entries: readonly NeedsYouEntry[];
  onSelect: (agentId: number) => void;
}

const TICK_MS = 1000;

/** A live log on the right edge of the desktop office: one line per agent stuck on a permission prompt,
 *  with the tool it waits on and how long it has waited. A line goes the moment the prompt is answered.
 *  A click focuses that agent's character. */
export function NeedsYouLog({ entries, onSelect }: NeedsYouLogProps) {
  // When each agent first showed up (state, so a render never reads the clock). Entries leave with the prompt.
  const [since, setSince] = useState<ReadonlyMap<number, number>>(new Map());
  const [now, setNow] = useState(() => Date.now());

  const idKey = entries.map((e) => e.id).join(',');
  useEffect(() => {
    const ids = new Set(entries.map((e) => e.id));
    setSince((prev) => {
      const next = new Map<number, number>();
      for (const id of ids) next.set(id, prev.get(id) ?? Date.now());
      return next;
    });
    // idKey stands in for entries (see above).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idKey]);

  const active = entries.length > 0;
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [active]);

  if (!active) return null;
  return (
    <div
      data-needs-you-log
      className="absolute right-10 top-1/4 z-50 pixel-panel p-6 max-w-xs flex flex-col gap-4 select-none pointer-events-auto"
    >
      <div className="text-lg">Needs you ({entries.length})</div>
      {entries.map((e) => (
        <button
          key={e.id}
          type="button"
          className="needs-you-card border-2 border-border bg-bg text-left p-4 cursor-pointer"
          title={e.tool}
          onClick={() => onSelect(e.id)}
        >
          <div>
            {e.name} · {formatWait(now - (since.get(e.id) ?? now))}
          </div>
          <div className="truncate text-sm opacity-75">{e.tool}</div>
        </button>
      ))}
    </div>
  );
}
