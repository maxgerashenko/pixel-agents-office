/** Options the local model drafted for a board card (the `decisionOptionsGenerated` message). */
export interface GeneratedOptionView {
  label: string;
  does: string;
  cost: string;
  recommended: boolean;
}

export interface DiagramStepView {
  label: string;
  arrow: string;
}

/** How a box is drawn in the "where it breaks" row. */
export type StepHealth = 'ok' | 'broken' | 'unreached';

export type DecisionDraft =
  | { state: 'asking' }
  | {
      state: 'ready';
      summary: string;
      options: GeneratedOptionView[];
      /** Empty when the model drew no diagram. */
      steps: DiagramStepView[];
      /** -1 when nothing breaks (a pure design question). */
      breaksAt: number;
      breakNote: string;
      /** The model was given the decision-diagram skill file (false: built-in rules). */
      usedSkill: boolean;
      /** The options are the issue's own answers (false: the model made them up). */
      fromIssue: boolean;
      /** The option written to the issue on GitHub; -1 until one was. */
      chosen: number;
      /** The option a tap is sending right now; -1 when none. Local only. */
      sending: number;
      chooseError: string;
    }
  | { state: 'error'; error: string };

const drafts = new Map<string, DecisionDraft>();
const listeners = new Set<() => void>();
const notify = () => {
  for (const l of listeners) l();
};

/** Pure: a draft out of a `decisionOptionsGenerated` message; null when it is malformed. */
export function draftFromMessage(msg: {
  summary?: unknown;
  options?: unknown;
  steps?: unknown;
  breaksAt?: unknown;
  breakNote?: unknown;
  usedSkill?: unknown;
  fromIssue?: unknown;
  chosen?: unknown;
  chooseError?: unknown;
  error?: unknown;
}): DecisionDraft | null {
  if (typeof msg.error === 'string' && msg.error) return { state: 'error', error: msg.error };
  if (!Array.isArray(msg.options)) return null;
  const options: GeneratedOptionView[] = [];
  for (const o of msg.options as Record<string, unknown>[]) {
    if (typeof o?.label !== 'string') continue;
    options.push({
      label: o.label,
      does: typeof o.does === 'string' ? o.does : '',
      cost: typeof o.cost === 'string' ? o.cost : '',
      recommended: o.recommended === true,
    });
  }
  if (options.length === 0) return null;
  const steps: DiagramStepView[] = [];
  for (const step of Array.isArray(msg.steps) ? (msg.steps as Record<string, unknown>[]) : []) {
    if (typeof step?.label !== 'string') continue;
    steps.push({ label: step.label, arrow: typeof step.arrow === 'string' ? step.arrow : '' });
  }
  const at = msg.breaksAt;
  const breaksAt = typeof at === 'number' && at >= 0 && at < steps.length ? at : -1;
  return {
    state: 'ready',
    summary: typeof msg.summary === 'string' ? msg.summary : '',
    options,
    steps,
    breaksAt,
    breakNote: breaksAt >= 0 && typeof msg.breakNote === 'string' ? msg.breakNote : '',
    usedSkill: msg.usedSkill === true,
    fromIssue: msg.fromIssue === true,
    chosen:
      typeof msg.chosen === 'number' && msg.chosen >= 0 && msg.chosen < options.length
        ? msg.chosen
        : -1,
    sending: -1,
    chooseError: typeof msg.chooseError === 'string' ? msg.chooseError : '',
  };
}

export function markAsking(cardId: string): void {
  drafts.set(cardId, { state: 'asking' });
  notify();
}

/** A tap on option `index`: shown as sending until the server answers. */
export function markSending(cardId: string, index: number): void {
  const draft = drafts.get(cardId);
  if (draft?.state !== 'ready') return;
  drafts.set(cardId, { ...draft, sending: index, chooseError: '' });
  notify();
}

export function setDecisionOptions(msg: {
  cardId?: unknown;
  summary?: unknown;
  options?: unknown;
  steps?: unknown;
  breaksAt?: unknown;
  breakNote?: unknown;
  usedSkill?: unknown;
  fromIssue?: unknown;
  chosen?: unknown;
  chooseError?: unknown;
  error?: unknown;
}): void {
  if (typeof msg.cardId !== 'string') return;
  const draft = draftFromMessage(msg);
  if (!draft) return;
  drafts.set(msg.cardId, draft);
  notify();
}

export function getDecisionDraft(cardId: string): DecisionDraft | undefined {
  return drafts.get(cardId);
}

export function subscribeDecisionDrafts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Pure: only Decision and Blocked cards offer the local model's options. */
export function offersGeneratedOptions(status: string): boolean {
  return status === 'needs_decision' || status === 'blocked';
}

/** Pure: boxes before the break work, the break is broken, the rest is never reached. */
export function stepHealth(index: number, breaksAt: number): StepHealth {
  if (breaksAt < 0 || index < breaksAt) return 'ok';
  return index === breaksAt ? 'broken' : 'unreached';
}
