/**
 * The whiteboard's big view: the GitHub board, one column per Status. The server sends every
 * issue with its column (`issueBoardUpdate`); this keeps the latest board and groups it.
 * Pure and DOM-free; WhiteboardModal draws it.
 */
import type { IssueBoardCard, IssueBoardStatus } from '../../../../core/src/messages.js';

export type IssueBoardCardView = IssueBoardCard;

/** The board's columns, left to right, with the names the GitHub board shows. The mission screen takes its order from here. */
export const ISSUE_BOARD_COLUMNS: ReadonlyArray<{ status: IssueBoardStatus; label: string }> = [
  { status: 'new', label: 'New' },
  { status: 'ready', label: 'Ready' },
  { status: 'in_progress', label: 'Coding' },
  { status: 'needs_design', label: 'Design' },
  { status: 'in_review', label: 'Review' },
  { status: 'needs_decision', label: 'Decision' },
  { status: 'person', label: 'Person' },
  { status: 'blocked', label: 'Blocked' },
  { status: 'done', label: 'Done' },
];

/** Columns kept off the board: backlog and finished issues are not active work (Blocked is shown, last). */
const HIDDEN_STATUSES: ReadonlySet<IssueBoardStatus> = new Set(['new', 'done']);

const KNOWN_STATUSES = new Set<string>(ISSUE_BOARD_COLUMNS.map((c) => c.status));

let board: IssueBoardCardView[] = [];

export function setIssueBoard(next: IssueBoardCardView[]): void {
  board = next.filter((c) => KNOWN_STATUSES.has(c.status));
}

export function getIssueBoard(): IssueBoardCardView[] {
  return board;
}

export interface IssueBoardColumn {
  status: IssueBoardStatus;
  label: string;
  cards: IssueBoardCardView[];
}

/** Every shown column in board order, each with its issues by number; empty columns are kept. */
export function issueBoardColumns(cards: IssueBoardCardView[]): IssueBoardColumn[] {
  return ISSUE_BOARD_COLUMNS.filter(({ status }) => !HIDDEN_STATUSES.has(status)).map(
    ({ status, label }) => ({
      status,
      label,
      cards: cards.filter((c) => c.status === status).sort((a, b) => a.number - b.number),
    }),
  );
}

/** The card after `currentId` in board order (column by column, top to bottom), wrapping from the
 *  last card to the first. Null when the board shows no cards. A current card that is no longer
 *  shown starts from the first card. */
export function nextIssueCardId(
  cards: IssueBoardCardView[],
  currentId: string | null,
): string | null {
  const ordered = issueBoardColumns(cards).flatMap((column) => column.cards);
  if (ordered.length === 0) return null;
  const index = ordered.findIndex((c) => c.id === currentId);
  return ordered[(index + 1) % ordered.length].id;
}

/** Issues on the shown columns. */
export function issueBoardShownCount(cards: IssueBoardCardView[]): number {
  return issueBoardColumns(cards).reduce((total, column) => total + column.cards.length, 0);
}

/** A card opens its issue only when the link is a github.com page. */
export function isOpenableIssueUrl(url: string): boolean {
  return url.startsWith('https://github.com/');
}

/** The details line for a card: its column name, plus its progress step when it has one. */
export function issueDetailsLine(card: IssueBoardCardView): string {
  const column = ISSUE_BOARD_COLUMNS.find((c) => c.status === card.status)?.label ?? card.status;
  const step = card.progress?.replace('_', ' ');
  return step && step !== column.toLowerCase() ? `${column} \u00b7 ${step}` : column;
}

export interface IssueDetailSection {
  label: string;
  text: string;
  /** True for a section the issue body lacks; shown in red so the gap is seen. */
  missing: boolean;
  /** Shown folded until the reader opens it. */
  collapsed: boolean;
}

/** Pure: the sections the expanded card shows. Before / After and Done when are always listed. */
export function issueDetailSections(card: IssueBoardCardView): IssueDetailSection[] {
  const { beforeAfter, doneWhen, blockedBy, scope, verify } = card.details;
  const sections: IssueDetailSection[] = [
    { label: 'Before / After', text: beforeAfter, missing: !beforeAfter, collapsed: false },
    { label: 'Done when', text: doneWhen, missing: !doneWhen, collapsed: false },
  ];
  if (blockedBy && blockedBy.toLowerCase() !== 'none')
    sections.push({ label: 'Blocked by', text: blockedBy, missing: false, collapsed: false });
  if (scope) sections.push({ label: 'Scope', text: scope, missing: false, collapsed: true });
  if (verify) sections.push({ label: 'Verify', text: verify, missing: false, collapsed: true });
  return sections;
}
