import { useEffect, useState } from 'react';

import { WHITEBOARD_MODAL_Z_INDEX, WHITEBOARD_REFRESH_MS } from '../constants.js';
import { getSkyLimitsDetail, lampColor, type SkyLimitDetail } from '../office/engine/skyDish.js';
import { Modal } from './ui/Modal.js';

const API_WINDOW_MS = 60 * 60 * 1000;

/** The share (0..1) of the limit's period that has passed: the hour before `resetsAt` for the
 *  hourly API limit, else this calendar month (UTC) for the monthly Actions allowance. */
function periodElapsed(resetsAt: number | undefined, now: number): number {
  if (resetsAt) return Math.min(1, Math.max(0, 1 - (resetsAt - now) / API_WINDOW_MS));
  const d = new Date(now);
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  const end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  return Math.min(1, Math.max(0, (now - start) / (end - start)));
}

function resetText(resetsAt: number | undefined, now: number): string {
  if (!resetsAt) return 'Resets at the start of next month';
  const min = Math.max(0, Math.round((resetsAt - now) / 60000));
  return `Resets in ${min} min`;
}

const DIAL_R = 70;
const DIAL_STROKE = 14;
const DIAL_ARC = Math.PI * DIAL_R;

/** A speed-test style half-circle dial: the arc fills left to right as the share climbs. */
function LimitDial({
  title,
  unit,
  detail,
  missing,
  now,
}: {
  title: string;
  unit: string;
  detail: SkyLimitDetail | null;
  missing: string;
  now: number;
}) {
  const share = detail && detail.limit > 0 ? Math.min(1, detail.used / detail.limit) : 0;
  const arc = `M ${DIAL_STROKE} ${DIAL_R + DIAL_STROKE} A ${DIAL_R} ${DIAL_R} 0 0 1 ${DIAL_R * 2 + DIAL_STROKE} ${DIAL_R + DIAL_STROKE}`;
  const size = DIAL_R * 2 + DIAL_STROKE * 2;
  return (
    <div className="flex flex-col items-center gap-[4px] flex-1" data-testid="usage-dashboard-dial">
      <span>{title}</span>
      <svg
        width={size}
        height={DIAL_R + DIAL_STROKE * 2}
        viewBox={`0 0 ${size} ${DIAL_R + DIAL_STROKE * 2}`}
      >
        <path d={arc} fill="none" strokeWidth={DIAL_STROKE} className="stroke-border" />
        <path
          d={arc}
          fill="none"
          strokeWidth={DIAL_STROKE}
          strokeDasharray={`${DIAL_ARC * share} ${DIAL_ARC}`}
          style={{ stroke: lampColor(share) }}
        />
        <text
          x={size / 2}
          y={DIAL_R}
          textAnchor="middle"
          className="fill-text"
          style={{ fontSize: 28 }}
        >
          {detail ? `${Math.round(share * 100)}%` : '--'}
        </text>
      </svg>
      <span className="text-text-muted text-xs text-center">
        {detail
          ? `${Math.round(detail.used).toLocaleString()} / ${Math.round(detail.limit).toLocaleString()} ${unit}`
          : missing}
      </span>
      {detail && (
        <>
          <span className="text-text-muted text-xs">{resetText(detail.resetsAt, now)}</span>
          <div className="w-[80%] flex flex-col gap-[2px]" data-testid="usage-dashboard-period">
            <div className="h-[4px] bg-border">
              <div
                className="h-full bg-accent"
                style={{ width: `${periodElapsed(detail.resetsAt, now) * 100}%` }}
              />
            </div>
            <span className="text-text-muted text-xs text-center">
              {Math.round(periodElapsed(detail.resetsAt, now) * 100)}% of the period passed
            </span>
          </div>
        </>
      )}
    </div>
  );
}

/** What the forest's radio dish and lamp mast gauge, with the numbers: opened by a tap on either. */
export function UsageDashboardModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [detail, setDetail] = useState(getSkyLimitsDetail);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!isOpen) return;
    const read = () => {
      setDetail(getSkyLimitsDetail());
      setNow(Date.now());
    };
    read();
    const timer = window.setInterval(read, WHITEBOARD_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  if (!isOpen) return null;
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="GitHub usage"
      zIndex={WHITEBOARD_MODAL_Z_INDEX}
      className="min-w-[min(520px,100%)]!"
    >
      <div className="flex flex-wrap justify-around gap-[16px] px-4 pb-4">
        <LimitDial
          title="Actions minutes"
          unit="min"
          detail={detail?.actions ?? null}
          now={now}
          missing="No data (the token needs Plan read access)"
        />
        <LimitDial
          title="API requests"
          unit="requests"
          detail={detail?.api ?? null}
          now={now}
          missing="No data (sign in with gh)"
        />
        <span className="text-text-muted text-xs w-full text-center">
          {detail?.tracking ? 'Tracking is on' : 'Tracking is off: the numbers may be old'}
        </span>
      </div>
    </Modal>
  );
}
