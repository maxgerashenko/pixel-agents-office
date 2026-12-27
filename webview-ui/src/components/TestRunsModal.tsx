import { useEffect, useState } from 'react';

import { WHITEBOARD_MODAL_Z_INDEX, WHITEBOARD_REFRESH_MS } from '../constants.js';
import { getSkyTestRuns, type SkyTestKind } from '../office/engine/skyTests.js';
import { Modal } from './ui/Modal.js';

type TestKind = 'e2e' | 'python';

const TITLES: Record<TestKind, string> = {
  e2e: 'E2E tests (tower)',
  python: 'Python tests (substation)',
};
const RUNNERS: Record<TestKind, string> = { e2e: 'Playwright', python: 'pytest' };

function TestSection({ kind, data }: { kind: TestKind; data: SkyTestKind | undefined }) {
  const hasResult = typeof data?.passed === 'number' && typeof data?.total === 'number';
  const failedCount = hasResult ? (data?.total ?? 0) - (data?.passed ?? 0) : 0;
  return (
    <>
      <span className="text-sm">{TITLES[kind]}</span>
      <div className="flex flex-col gap-[12px]" data-testid={`test-runs-${kind}`}>
        <div className="flex gap-[24px]">
          <div className="flex flex-col">
            <span className="text-text-muted text-xs">Running now</span>
            <span style={{ fontSize: 28 }}>{data?.running ?? 0}</span>
          </div>
          <div className="flex flex-col">
            <span className="text-text-muted text-xs">Latest result</span>
            <span style={{ fontSize: 28 }}>
              {hasResult ? `${data?.passed} / ${data?.total}` : '--'}
            </span>
          </div>
          {hasResult && (
            <div className="flex flex-col">
              <span className="text-text-muted text-xs">Failed</span>
              <span style={{ fontSize: 28 }}>{failedCount}</span>
            </div>
          )}
        </div>
        {!hasResult && (
          <span className="text-text-muted text-xs">
            No result reported yet: a script can write it to ~/.pixel-agents/test-runs.json.
          </span>
        )}
        <div className="flex flex-col gap-[4px]">
          <span className="text-text-muted text-xs">
            {RUNNERS[kind]} runs on this machine (the one the office server runs on)
          </span>
          {data?.processes && data.processes.length > 0 ? (
            data.processes.map((p) => (
              <div key={p.pid} className="flex gap-[8px] text-xs">
                <span className="text-text-muted">{p.elapsed || '-'}</span>
                <span className="break-all">{p.command}</span>
              </div>
            ))
          ) : (
            <span className="text-xs">None running</span>
          )}
        </div>
        {data?.failed && data.failed.length > 0 && (
          <div className="flex flex-col gap-[4px]">
            <span className="text-text-muted text-xs">Failed tests</span>
            {data.failed.map((name) => (
              <span key={name} className="text-xs break-all">
                {name}
              </span>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

/** What a tap on the tower or the substation opens: both test types together (python on the left like the substation, e2e on the right like the tower), the runs going on
 *  the machine the office server runs on (the Mac), the latest reported result and the failed
 *  tests. */
export function TestRunsModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [runs, setRuns] = useState(getSkyTestRuns);
  useEffect(() => {
    if (!isOpen) return;
    const read = () => setRuns(getSkyTestRuns());
    read();
    const timer = window.setInterval(read, WHITEBOARD_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  if (!isOpen) return null;
  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Tests"
      zIndex={WHITEBOARD_MODAL_Z_INDEX}
      className="min-w-[min(860px,100%)]!"
    >
      <div className="flex flex-wrap gap-[16px] px-4 pb-4" data-testid="test-runs-modal">
        <div className="flex flex-1 flex-col gap-[8px] min-w-[300px]">
          <TestSection kind="python" data={runs?.python} />
        </div>
        <div className="w-[2px] self-stretch bg-border" />
        <div className="flex flex-1 flex-col gap-[8px] min-w-[300px]">
          <TestSection kind="e2e" data={runs?.e2e} />
        </div>
      </div>
    </Modal>
  );
}
