import { useEffect, useState } from 'react';

import { WHITEBOARD_MODAL_Z_INDEX, WHITEBOARD_REFRESH_MS } from '../constants.js';
import { getSkyLimitsDetail, lampColor, type SkyLimitDetail } from '../office/engine/skyDish.js';
import { Modal } from './ui/Modal.js';

function resetText(resetsAt: number | undefined, now: number): string {
  if (!resetsAt) return 'Resets at the start of next month';
  const min = Math.max(0, Math.round((resetsAt - now) / 60000));
  return `Resets in ${min} min`;
}

function LimitRow({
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
  return (
    <div className="flex flex-col gap-[6px]" data-testid="usage-dashboard-row">
      <div className="flex items-baseline justify-between gap-[12px]">
        <span>{title}</span>
        <span className="text-text-muted text-xs">
          {detail
            ? `${Math.round(detail.used).toLocaleString()} / ${Math.round(detail.limit).toLocaleString()} ${unit} (${Math.round(share * 100)}%)`
            : missing}
        </span>
      </div>
      <div className="h-[8px] bg-border">
        <div
          className="h-full"
          style={{ width: `${share * 100}%`, backgroundColor: lampColor(share) }}
        />
      </div>
      {detail && <span className="text-text-muted text-xs">{resetText(detail.resetsAt, now)}</span>}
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
      className="min-w-[min(480px,100%)]!"
    >
      <div className="flex flex-col gap-[16px] px-4 pb-4">
        <LimitRow
          title="Actions minutes (radio dish)"
          unit="min"
          detail={detail?.actions ?? null}
          now={now}
          missing="No data (the token needs Plan read access)"
        />
        <LimitRow
          title="API requests (lamp mast)"
          unit="requests"
          detail={detail?.api ?? null}
          now={now}
          missing="No data (sign in with gh)"
        />
        <span className="text-text-muted text-xs">
          {detail?.tracking ? 'Tracking is on' : 'Tracking is off: the numbers may be old'}
        </span>
      </div>
    </Modal>
  );
}
