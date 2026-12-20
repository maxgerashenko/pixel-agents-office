/** Options the local model drafted for a board card (the `decisionOptionsGenerated` message). */
export interface GeneratedOptionView {
  label: string;
  does: string;
  cost: string;
  recommended: boolean;
}

export type DecisionDraft =
  | { state: 'asking' }
  | { state: 'ready'; summary: string; options: GeneratedOptionView[] }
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
  return {
    state: 'ready',
    summary: typeof msg.summary === 'string' ? msg.summary : '',
    options,
  };
}

export function markAsking(cardId: string): void {
  drafts.set(cardId, { state: 'asking' });
  notify();
}

export function setDecisionOptions(msg: {
  cardId?: unknown;
  summary?: unknown;
  options?: unknown;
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
