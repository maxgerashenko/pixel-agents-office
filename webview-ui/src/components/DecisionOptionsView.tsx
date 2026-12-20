import { useSyncExternalStore } from 'react';

import { transport } from '../transport/index.js';
import {
  type DiagramStepView,
  getDecisionDraft,
  markAsking,
  markSending,
  offersGeneratedOptions,
  stepHealth,
  subscribeDecisionDrafts,
} from './decisionOptions.js';

const HEALTH_CLASS = {
  ok: 'border-green-400 text-green-400',
  broken: 'border-red-400 text-red-400',
  unreached: 'border-border text-text-muted',
} as const;

/** One row of boxes joined by labelled arrows; `plain` draws every box neutral. */
function StepRow({
  steps,
  breaksAt,
  plain = false,
}: {
  steps: DiagramStepView[];
  breaksAt: number;
  plain?: boolean;
}) {
  return (
    <div data-testid="decision-diagram-row" className="flex flex-row items-stretch w-full">
      {steps.flatMap((step, index) => {
        const health = stepHealth(index, breaksAt);
        const box = (
          <div
            key={`box-${index}`}
            data-health={plain ? 'plain' : health}
            className={`flex-1 min-w-0 flex items-center justify-center text-center bg-bg border-2 p-[8px] text-xs ${plain ? 'border-border' : HEALTH_CLASS[health]}`}
          >
            {step.label}
          </div>
        );
        if (index === steps.length - 1) return [box];
        const dead = !plain && health !== 'ok';
        return [
          box,
          <div
            key={`arrow-${index}`}
            className={`flex-none w-[72px] flex flex-col items-center justify-center text-xs ${dead ? 'text-red-400' : 'text-text-muted'}`}
          >
            <span className="leading-none">{step.arrow}</span>
            <span className="leading-none">{dead ? '--x->' : '---->'}</span>
          </div>,
        ];
      })}
    </div>
  );
}

/**
 * In the top right controls of a Decision or Blocked card's details: asks the local model for
 * options. Asking writes nothing to GitHub.
 */
export function DecisionOptionsAskButton({ cardId, status }: { cardId: string; status: string }) {
  const draft = useSyncExternalStore(subscribeDecisionDrafts, () => getDecisionDraft(cardId));
  if (!offersGeneratedOptions(status)) return null;
  const asking = draft?.state === 'asking';
  return (
    <button
      type="button"
      data-testid="decision-options-ask"
      disabled={asking}
      aria-label="Suggest options"
      title="Suggest options: asks the local model on this computer; asking writes nothing to GitHub"
      onClick={() => {
        markAsking(cardId);
        transport.send({ type: 'generateDecisionOptions', cardId });
      }}
      className="w-[65px] text-sm bg-bg border-2 border-border px-[4px] py-[4px] cursor-pointer hover:border-accent"
    >
      {asking ? '...' : 'Suggest'}
    </button>
  );
}

/**
 * In the card details of a Decision or Blocked card: the local model's answer, drawn as a summary plus one box per option (the recommended one outlined).
 * A tap on an option decides: the server ticks that answer on the issue (its own box when the
 * options are the issue's answers, else the options are written into the issue with it ticked).
 */
export function DecisionOptionsView({ cardId, status }: { cardId: string; status: string }) {
  const draft = useSyncExternalStore(subscribeDecisionDrafts, () => getDecisionDraft(cardId));
  if (!offersGeneratedOptions(status) || !draft || draft.state === 'asking') return null;
  return (
    <div data-testid="decision-options" className="flex flex-col gap-[8px] w-full">
      {draft?.state === 'error' && (
        <div data-testid="decision-options-error" className="text-xs text-red-400">
          {draft.error}
        </div>
      )}
      {draft?.state === 'ready' && (
        <>
          {draft.summary && <div className="text-xs">{draft.summary}</div>}
          {draft.steps.length > 0 && (
            <>
              <div className="text-xs text-text-muted">1. How it works today</div>
              <StepRow steps={draft.steps} breaksAt={-1} plain />
              {draft.breaksAt >= 0 && (
                <>
                  <div className="text-xs text-text-muted">2. Where it breaks</div>
                  <StepRow steps={draft.steps} breaksAt={draft.breaksAt} />
                  {draft.breakNote && (
                    <div data-testid="decision-break-note" className="text-xs text-red-400">
                      {draft.breakNote}
                    </div>
                  )}
                </>
              )}
              <div className="text-xs text-text-muted">
                {draft.breaksAt >= 0 ? '3' : '2'}. The options
              </div>
            </>
          )}
          <div className="flex flex-row items-stretch gap-[8px] w-full">
            {draft.options.map((option, index) => (
              <button
                key={`${index}-${option.label}`}
                type="button"
                data-testid="decision-option-box"
                data-chosen={draft.chosen === index}
                disabled={draft.sending >= 0}
                title="Decides the issue: writes this answer to it on GitHub"
                onClick={() => {
                  markSending(cardId, index);
                  transport.send({ type: 'chooseDecisionOption', cardId, optionIndex: index });
                }}
                className={`flex-1 min-w-0 min-h-[44px] flex flex-col gap-[4px] text-left bg-bg border-2 p-[8px] text-xs text-text cursor-pointer hover:border-accent ${draft.chosen === index ? 'border-green-400' : option.recommended ? 'border-accent' : 'border-border'}`}
              >
                <div className="text-sm text-accent-bright">
                  {draft.sending === index ? '[...] ' : ''}
                  {draft.chosen === index ? '[x] ' : ''}
                  {String.fromCharCode(65 + index)}: {option.label}
                  {option.recommended ? ' (recommended)' : ''}
                </div>
                {option.does && <div>{option.does}</div>}
                {option.cost && <div className="text-text-muted">Cost: {option.cost}</div>}
              </button>
            ))}
          </div>
          {draft.chooseError && (
            <div data-testid="decision-choose-error" className="text-xs text-red-400">
              {draft.chooseError}
            </div>
          )}
          <div data-testid="decision-choose-line" className="text-xs text-text-muted">
            {draft.chosen >= 0
              ? `Option ${String.fromCharCode(65 + draft.chosen)} is written to the issue on GitHub as your answer`
              : draft.fromIssue
                ? 'Tap an option to decide: it ticks that answer on the issue on GitHub'
                : 'Tap an option to decide: the options are written to the issue on GitHub with yours ticked'}
          </div>
          <div data-testid="decision-skill-line" className="text-xs text-text-muted">
            {draft.usedSkill
              ? 'Made by the local model with the decision-diagram skill'
              : 'Skill file not found: the local model used the built-in rules'}
          </div>
        </>
      )}
    </div>
  );
}
