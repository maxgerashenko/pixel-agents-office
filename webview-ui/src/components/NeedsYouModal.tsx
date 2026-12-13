import { NEEDS_YOU_MODAL_Z_INDEX } from '../constants.js';
import { Button } from './ui/Button.js';
import { Modal } from './ui/Modal.js';

export interface NeedsYouEntry {
  agentId: number;
  name: string;
  /** What the agent is asking permission for, one line per blocked tool. */
  requests: string[];
}

interface NeedsYouModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Every waiting agent (live), or just the tapped one when `onlyAgentId` is set. */
  entries: NeedsYouEntry[];
  onlyAgentId: number | null;
  /** Raise the agent's terminal / focus it, then close. */
  onOpenAgent: (agentId: number) => void;
}

/** What the "Needs you" cards are waiting for. Opens from the Needs you label (all waiting agents)
 *  or from a pink/purple card (that agent). Data is live: it empties as permissions are answered. */
export function NeedsYouModal({
  isOpen,
  onClose,
  entries,
  onlyAgentId,
  onOpenAgent,
}: NeedsYouModalProps) {
  const shown = onlyAgentId === null ? entries : entries.filter((e) => e.agentId === onlyAgentId);
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={onlyAgentId === null ? `Needs you (${shown.length})` : 'Needs you'}
      zIndex={NEEDS_YOU_MODAL_Z_INDEX}
      className="min-w-[min(560px,100%)]!"
    >
      <div className="flex flex-col gap-[10px] px-4 pb-4" data-testid="needs-you-modal">
        {shown.length === 0 && (
          <span className="text-xs text-text-muted">Nothing is waiting on you any more.</span>
        )}
        {shown.map((e) => (
          <div key={e.agentId} className="border-2 border-border p-[8px] flex flex-col gap-[6px]">
            <div className="flex items-center justify-between gap-[8px]">
              <span className="text-accent-bright">{e.name}</span>
              <Button size="sm" onClick={() => onOpenAgent(e.agentId)}>
                Open
              </Button>
            </div>
            <span className="text-xs text-text-muted">Asks permission to:</span>
            {e.requests.map((r, i) => (
              <span key={i} className="text-xs break-all" data-testid="needs-you-request">
                {r}
              </span>
            ))}
          </div>
        ))}
      </div>
    </Modal>
  );
}
