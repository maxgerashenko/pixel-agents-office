import { useSyncExternalStore } from 'react';

import { transport } from '../transport/index.js';
import {
  getDecisionDraft,
  markAsking,
  offersGeneratedOptions,
  subscribeDecisionDrafts,
} from './decisionOptions.js';

/**
 * In the card details of a Decision or Blocked card: a button asks the local model for options,
 * and the answer is drawn as a summary plus one box per option (the recommended one outlined).
 * The options are suggestions only; ticking an answer on the issue stays with the real options.
 */
export function DecisionOptionsView({ cardId, status }: { cardId: string; status: string }) {
  const draft = useSyncExternalStore(subscribeDecisionDrafts, () => getDecisionDraft(cardId));
  if (!offersGeneratedOptions(status)) return null;
  const asking = draft?.state === 'asking';
  return (
    <div data-testid="decision-options" className="flex flex-col gap-[8px] w-full">
      <button
        type="button"
        data-testid="decision-options-ask"
        disabled={asking}
        title="Asks the local model on this computer; nothing is written to GitHub"
        onClick={() => {
          markAsking(cardId);
          transport.send({ type: 'generateDecisionOptions', cardId });
        }}
        className="w-full min-h-[44px] text-left text-sm bg-bg border-2 border-border px-[10px] py-[6px] cursor-pointer hover:border-accent"
      >
        {asking ? 'Local model is thinking...' : 'Suggest options (local model)'}
      </button>
      {draft?.state === 'error' && (
        <div data-testid="decision-options-error" className="text-xs text-red-400">
          {draft.error}
        </div>
      )}
      {draft?.state === 'ready' && (
        <>
          {draft.summary && <div className="text-xs">{draft.summary}</div>}
          <div className="flex flex-row gap-[8px] w-full">
            {draft.options.map((option, index) => (
              <div
                key={`${index}-${option.label}`}
                data-testid="decision-option-box"
                className={`flex-1 min-w-0 flex flex-col gap-[4px] bg-bg border-2 p-[8px] text-xs ${option.recommended ? 'border-accent' : 'border-border'}`}
              >
                <div className="text-sm text-accent-bright">
                  {String.fromCharCode(65 + index)}: {option.label}
                  {option.recommended ? ' (recommended)' : ''}
                </div>
                {option.does && <div>{option.does}</div>}
                {option.cost && <div className="text-text-muted">Cost: {option.cost}</div>}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
