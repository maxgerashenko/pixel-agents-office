import {
  BLOCKED_GRAPH_ARROW_PX,
  BLOCKED_GRAPH_COLUMN_GAP,
  BLOCKED_GRAPH_LANE_PX,
  BLOCKED_GRAPH_LANES,
  BLOCKED_GRAPH_LINE_PX,
  BLOCKED_GRAPH_NODE_H,
  BLOCKED_GRAPH_NODE_W,
  BLOCKED_GRAPH_ROW_GAP,
  MISSION_SCREEN_COLORS,
} from '../constants.js';
import { blockedGraph, type BlockedGraphNode } from '../office/engine/blockedGraph.js';
import { ISSUE_BOARD_COLUMNS, type IssueBoardCardView } from '../office/engine/issueBoard.js';

const nodeX = (node: BlockedGraphNode) =>
  node.level * (BLOCKED_GRAPH_NODE_W + BLOCKED_GRAPH_COLUMN_GAP);
const nodeY = (node: BlockedGraphNode) => node.row * (BLOCKED_GRAPH_NODE_H + BLOCKED_GRAPH_ROW_GAP);

/** A node's border: the mission screen's colour for its status, green once done. */
function nodeColor(node: BlockedGraphNode): string {
  if (node.status === 'done') return 'var(--color-status-success)';
  return MISSION_SCREEN_COLORS[node.status] ?? 'var(--color-border)';
}

function statusWord(node: BlockedGraphNode): string {
  return ISSUE_BOARD_COLUMNS.find((c) => c.status === node.status)?.label ?? 'Not on board';
}

/**
 * The board's Blocked view: every blocked issue and what blocks it, blockers on the left, an
 * arrow from each blocker to the issue it blocks. A tap on an issue opens its details.
 */
export function BlockedGraphView({
  cards,
  onSelect,
}: {
  cards: IssueBoardCardView[];
  onSelect: (id: string) => void;
}) {
  const graph = blockedGraph(cards);
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const width =
    graph.levels * (BLOCKED_GRAPH_NODE_W + BLOCKED_GRAPH_COLUMN_GAP) - BLOCKED_GRAPH_COLUMN_GAP;
  const height =
    graph.rows * (BLOCKED_GRAPH_NODE_H + BLOCKED_GRAPH_ROW_GAP) - BLOCKED_GRAPH_ROW_GAP;
  const arrow = BLOCKED_GRAPH_ARROW_PX;

  if (graph.nodes.length === 0) {
    return (
      <div data-testid="blocked-graph" className="p-4 text-sm text-text-muted">
        No blocked issues.
      </div>
    );
  }

  return (
    <div data-testid="blocked-graph" className="relative text-text" style={{ width, height }}>
      <svg
        width={width}
        height={height}
        className="absolute inset-0 text-text-muted pointer-events-none"
        aria-hidden="true"
      >
        {graph.edges.map((edge) => {
          const from = byId.get(edge.from);
          const to = byId.get(edge.to);
          if (!from || !to) return null;
          const y1 = nodeY(from) + BLOCKED_GRAPH_NODE_H / 2;
          const y2 = nodeY(to) + BLOCKED_GRAPH_NODE_H / 2;
          const forward = to.level > from.level;
          // Forward: out of the blocker's right side, a square bend in the gap before the
          // blocked issue, into its left side. A loop's closing arrow runs back under the row.
          const x1 = nodeX(from) + BLOCKED_GRAPH_NODE_W;
          const x2 = nodeX(to);
          const lane =
            ((from.row % BLOCKED_GRAPH_LANES) - (BLOCKED_GRAPH_LANES - 1) / 2) *
            BLOCKED_GRAPH_LANE_PX;
          const bendX = forward ? x2 - BLOCKED_GRAPH_COLUMN_GAP / 2 + lane : x1 + arrow;
          const points = forward
            ? `${x1},${y1} ${bendX},${y1} ${bendX},${y2} ${x2 - arrow},${y2}`
            : `${x1},${y1} ${bendX},${y1} ${bendX},${nodeY(from) + BLOCKED_GRAPH_NODE_H + arrow} ${x2 - arrow * 2},${nodeY(from) + BLOCKED_GRAPH_NODE_H + arrow} ${x2 - arrow * 2},${y2} ${x2 - arrow},${y2}`;
          return (
            <g key={`${edge.from}>${edge.to}`} data-testid="blocked-graph-edge">
              <polyline
                points={points}
                fill="none"
                stroke="currentColor"
                strokeWidth={BLOCKED_GRAPH_LINE_PX}
                shapeRendering="crispEdges"
              />
              <polygon
                points={`${x2},${y2} ${x2 - arrow},${y2 - arrow / 2 - 1} ${x2 - arrow},${y2 + arrow / 2 + 1}`}
                fill="currentColor"
              />
            </g>
          );
        })}
      </svg>
      {graph.nodes.map((node) => (
        <button
          key={node.id}
          type="button"
          data-testid="blocked-graph-node"
          title={node.id}
          disabled={!node.card}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(node.id);
          }}
          className="absolute box-border flex flex-col justify-center text-left bg-bg border-2 px-[8px] py-0 cursor-pointer hover:bg-bg-thumb disabled:cursor-default"
          style={{
            left: nodeX(node),
            top: nodeY(node),
            width: BLOCKED_GRAPH_NODE_W,
            height: BLOCKED_GRAPH_NODE_H,
            borderColor: nodeColor(node),
            lineHeight: 1.2,
          }}
        >
          <span className="flex justify-between items-baseline gap-[6px] w-full">
            <span className="text-base text-accent-bright">#{node.number}</span>
            <span className="text-2xs" style={{ color: nodeColor(node) }}>
              {statusWord(node)}
            </span>
          </span>
          {node.card && (
            <span className="block w-full text-2xs text-text overflow-hidden text-ellipsis whitespace-nowrap">
              {node.card.title}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
