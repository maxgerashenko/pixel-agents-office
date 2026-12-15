import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import {
  AUTO_REVIEW_BEACON,
  AUTO_REVIEW_BEACON_COLOR,
  AUTO_REVIEW_BLIMP,
  AUTO_REVIEW_BLIMP_SCALE,
  AUTO_REVIEW_CHECK_MS,
  AUTO_REVIEW_ERROR_SHOW_MS,
  AUTO_REVIEW_PROPELLER,
} from '../constants.js';
import { skyAt, skyFractionNow, skyOverride } from '../office/engine/skyCycle.js';
import { transport } from '../transport/index.js';
import {
  beaconLit,
  blimpPalette,
  getAutoReview,
  nextAutoReview,
  spriteRuns,
  subscribeAutoReview,
} from './autoReview.js';

const isNight = (): boolean => skyAt(skyOverride() ?? skyFractionNow(new Date())).starAlpha >= 0.5;

/**
 * Top-left sky control: the AUTO REVIEW blimp. It shows the flow repo's `AUTO_REVIEW`
 * variable as GitHub holds it (blue and gold, propeller turning, a red beacon blinking on top = on; drained grey, still =
 * off) and a tap flips it. Nothing here is optimistic: the blimp blinks while the server
 * applies the tap, then shows the value read back.
 */
export function AutoReviewBlimp({
  readOnly = false,
  className = '',
}: {
  readOnly?: boolean;
  className?: string;
}) {
  const view = useSyncExternalStore(subscribeAutoReview, getAutoReview);
  const [night, setNight] = useState(isNight);
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    const id = setInterval(() => {
      setNight(isNight());
      setBeat((b) => b + 1);
    }, AUTO_REVIEW_CHECK_MS);
    return () => clearInterval(id);
  }, []);

  // the reason for a refused tap shows for a while, then clears itself
  const [shownError, setShownError] = useState<string | null>(null);
  useEffect(() => {
    setShownError(view.error);
    if (!view.error) return;
    const id = setTimeout(() => setShownError(null), AUTO_REVIEW_ERROR_SHOW_MS);
    return () => clearTimeout(id);
  }, [view]);

  const runs = useMemo(() => spriteRuns(AUTO_REVIEW_BLIMP), []);
  if (!view.known) return null;

  const on = view.state === 'on';
  const palette = blimpPalette(view.state, night);
  const cols = AUTO_REVIEW_BLIMP[0].length;
  const rows = AUTO_REVIEW_BLIMP.length;
  const blade = AUTO_REVIEW_PROPELLER[on ? beat % 2 : 0];
  const label =
    view.state === 'unknown'
      ? 'Auto review: could not read it from GitHub'
      : `Auto review is ${view.state}`;

  return (
    <div className={`flex flex-col items-start ${className}`}>
      <button
        data-testid="auto-review-blimp"
        data-auto-review={view.state}
        data-pending={view.pending ? 'true' : 'false'}
        data-sky={night ? 'night' : 'day'}
        role="switch"
        aria-checked={on}
        aria-label={label}
        title={readOnly ? label : `${label}. Tap to switch it ${on ? 'off' : 'on'}`}
        disabled={readOnly}
        className={`auto-review-blimp bg-transparent border-0 p-4 select-none touch-manipulation ${
          readOnly ? 'cursor-default' : 'cursor-pointer'
        }`}
        onClick={() => {
          const enabled = nextAutoReview(view);
          if (enabled !== null) transport.send({ type: 'setAutoReview', enabled });
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <svg
          width={cols * AUTO_REVIEW_BLIMP_SCALE}
          height={rows * AUTO_REVIEW_BLIMP_SCALE}
          viewBox={`0 0 ${cols} ${rows}`}
          shapeRendering="crispEdges"
          aria-hidden="true"
          className="auto-review-sprite overflow-visible"
        >
          {runs.map((r) => (
            <rect
              key={`${r.x}:${r.y}`}
              x={r.x}
              y={r.y}
              width={r.width}
              height={1}
              fill={palette[r.ch]}
            />
          ))}
          <rect x={blade[0]} y={blade[1]} width={blade[2]} height={blade[3]} fill={palette.P} />
          {beaconLit(view.state, beat) && (
            <rect
              data-testid="auto-review-beacon"
              x={AUTO_REVIEW_BEACON[0]}
              y={AUTO_REVIEW_BEACON[1]}
              width={AUTO_REVIEW_BEACON[2]}
              height={AUTO_REVIEW_BEACON[3]}
              fill={AUTO_REVIEW_BEACON_COLOR}
            />
          )}
        </svg>
      </button>
      {shownError && (
        <div
          data-testid="auto-review-error"
          className="mt-4 px-8 py-4 text-xs text-text bg-bg border-2 border-border shadow-pixel"
          style={{ maxWidth: cols * AUTO_REVIEW_BLIMP_SCALE + 80 }}
        >
          {shownError}
        </div>
      )}
    </div>
  );
}
