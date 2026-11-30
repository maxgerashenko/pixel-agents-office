/**
 * The Blocked view of the board: a graph whose nodes are issues and whose arrows run from a
 * blocker to the issue it blocks. It starts from the issues in the Blocked column, reads the
 * numbers in each one's "Blocked by" section, and follows those blockers' own blockers. A blocker
 * the board does not hold (closed long ago, or never fetched) is still a node, with its number only.
 * Pure and DOM-free; WhiteboardModal draws it.
 */
import type { IssueBoardStatus } from '../../../../core/src/messages.js';
import type { IssueBoardCardView } from './issueBoard.js';

export interface BlockedGraphNode {
  /** owner/repo#number, the card id. */
  id: string;
  number: number;
  /** Missing for a blocker the board does not hold. */
  card?: IssueBoardCardView;
  status: IssueBoardStatus | 'unknown';
  /** Column, left to right: 0 for an issue nothing blocks, else one past its deepest blocker. */
  level: number;
  /** Position inside its column, top to bottom. */
  row: number;
}

export interface BlockedGraphEdge {
  /** The blocker. */
  from: string;
  /** The issue it blocks. */
  to: string;
}

export interface BlockedGraph {
  nodes: BlockedGraphNode[];
  edges: BlockedGraphEdge[];
  /** Column count and the tallest column's node count, for sizing the drawing. */
  levels: number;
  rows: number;
}

/** Issue numbers a "Blocked by" text names: `#12` and issue links; "none" names nothing. */
export function blockerNumbersOf(blockedBy: string): number[] {
  const numbers = new Set<number>();
  for (const match of blockedBy.matchAll(/(?:#|\/issues\/)(\d+)/g)) numbers.add(Number(match[1]));
  return [...numbers];
}

export function blockedGraph(cards: IssueBoardCardView[]): BlockedGraph {
  const cardById = new Map(cards.map((c) => [c.id, c]));
  const nodes = new Map<string, BlockedGraphNode>();
  const edges: BlockedGraphEdge[] = [];
  const blockersOf = new Map<string, string[]>();

  const visit = (id: string, number: number): void => {
    if (nodes.has(id)) return;
    const card = cardById.get(id);
    nodes.set(id, { id, number, card, status: card?.status ?? 'unknown', level: 0, row: 0 });
    if (!card) return;
    const repo = id.slice(0, id.lastIndexOf('#'));
    const blockers: string[] = [];
    for (const blockerNumber of blockerNumbersOf(card.details.blockedBy)) {
      if (blockerNumber === number) continue;
      const blockerId = `${repo}#${blockerNumber}`;
      blockers.push(blockerId);
      edges.push({ from: blockerId, to: id });
      visit(blockerId, blockerNumber);
    }
    blockersOf.set(id, blockers);
  };
  for (const card of cards) if (card.status === 'blocked') visit(card.id, card.number);

  // Longest path from an unblocked issue; a blocker loop is cut where it closes
  const levelOf = new Map<string, number>();
  const walking = new Set<string>();
  const level = (id: string): number => {
    const known = levelOf.get(id);
    if (known !== undefined) return known;
    if (walking.has(id)) return 0;
    walking.add(id);
    let deepest = 0;
    for (const blocker of blockersOf.get(id) ?? []) deepest = Math.max(deepest, level(blocker) + 1);
    walking.delete(id);
    levelOf.set(id, deepest);
    return deepest;
  };
  for (const node of nodes.values()) node.level = level(node.id);

  // Each column is ordered by where its blockers sit, so arrows cross less; ties by number
  const levels = nodes.size ? Math.max(...[...nodes.values()].map((n) => n.level)) + 1 : 0;
  let rows = 0;
  for (let l = 0; l < levels; l++) {
    const column = [...nodes.values()].filter((n) => n.level === l);
    const weight = (n: BlockedGraphNode): number => {
      const placed = (blockersOf.get(n.id) ?? [])
        .map((id) => nodes.get(id))
        .filter((b): b is BlockedGraphNode => !!b && b.level < l);
      return placed.length ? placed.reduce((sum, b) => sum + b.row, 0) / placed.length : Infinity;
    };
    const weights = new Map(column.map((n) => [n.id, weight(n)]));
    column.sort((a, b) => {
      const wa = weights.get(a.id) ?? Infinity;
      const wb = weights.get(b.id) ?? Infinity;
      return wa === wb ? a.number - b.number : wa - wb;
    });
    column.forEach((n, i) => (n.row = i));
    rows = Math.max(rows, column.length);
  }

  return { nodes: [...nodes.values()], edges, levels, rows };
}
