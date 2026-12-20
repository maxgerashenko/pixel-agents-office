import { useEffect, useState } from 'react';

import { WHITEBOARD_MODAL_Z_INDEX, WHITEBOARD_REFRESH_MS } from '../constants.js';
import { blockedGraph } from '../office/engine/blockedGraph.js';
import {
  getIssueBoard,
  isOpenableIssueUrl,
  issueBoardColumns,
  issueBoardShownCount,
  issueDetailSections,
  issueDetailsLine,
  nextIssueCardId,
} from '../office/engine/issueBoard.js';
import { transport } from '../transport/index.js';
import { BlockedGraphView } from './BlockedGraphView.js';
import { DecisionOptionsAskButton, DecisionOptionsView } from './DecisionOptionsView.js';
import { Modal } from './ui/Modal.js';

/** The board scrolls inside the modal (not the modal itself), so column titles stay pinned and the
 *  details panel, laid over this fixed-size area, always opens on the visible screen. */
const BOARD_SCROLL_MAX_HEIGHT = 'calc(100vh - 170px)';

type BoardView = 'board' | 'blocked';

/**
 * The whiteboard's big view: the GitHub board, one column per Status, kept live while open. Its
 * Blocked view swaps the columns for the blocker graph; the Blocked column title opens it, and
 * the mission screen's Blocked count opens the modal straight on it (`initialView`).
 */
export function WhiteboardModal({
  isOpen,
  onClose,
  initialView = 'board',
}: {
  isOpen: boolean;
  onClose: () => void;
  initialView?: BoardView;
}) {
  const [view, setView] = useState<BoardView>(initialView);
  const [cards, setCards] = useState(getIssueBoard);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sentOptionKey, setSentOptionKey] = useState<string | null>(null);
  const selectCard = (id: string) => setSelectedId(id);

  useEffect(() => {
    if (!isOpen) return;
    const read = () => setCards(getIssueBoard());
    read();
    setSelectedId(null);
    setView(initialView);
    const timer = window.setInterval(read, WHITEBOARD_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [isOpen, initialView]);

  const selected = cards.find((c) => c.id === selectedId) ?? null;
  const openCount = issueBoardShownCount(cards);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        view === 'blocked'
          ? `Blocked (${cards.filter((c) => c.status === 'blocked').length})`
          : `Board (${openCount})`
      }
      zIndex={WHITEBOARD_MODAL_Z_INDEX}
      className="min-w-[min(960px,100%)]!"
    >
      <div className="relative" style={{ minHeight: selected ? 'min(70vh, 640px)' : undefined }}>
        {view === 'blocked' && (
          <div className="flex flex-col gap-[12px] px-4 pb-4">
            <div className="flex items-center justify-between gap-[12px]">
              <span className="text-xs text-text-muted">
                {blockedGraph(cards).nodes.length > 0 &&
                  'Blocker \u2192 blocked. Tap an issue for its details.'}
              </span>
              <button
                type="button"
                data-testid="blocked-graph-back"
                onClick={() => setView('board')}
                className="flex-none w-[130px] min-h-[44px] text-sm bg-bg border-2 border-border px-[10px] py-[4px] cursor-pointer hover:border-accent"
              >
                Board
              </button>
            </div>
            <div
              data-testid="blocked-graph-scroll"
              className="overflow-auto border-2 border-border bg-bg-dark p-[16px]"
              style={{ maxHeight: BOARD_SCROLL_MAX_HEIGHT, minHeight: 'min(50vh, 420px)' }}
            >
              <BlockedGraphView cards={cards} onSelect={selectCard} />
            </div>
          </div>
        )}
        <div
          data-testid="issue-board"
          onClick={() => setSelectedId(null)}
          className={`gap-4 px-4 pb-4 overflow-auto items-start text-text ${view === 'board' ? 'flex' : 'hidden'}`}
          style={{ maxHeight: BOARD_SCROLL_MAX_HEIGHT }}
        >
          {issueBoardColumns(cards).map((column) => (
            <section
              key={column.status}
              data-testid={`issue-board-column-${column.status}`}
              className="flex-none w-[150px] border-2 border-border bg-bg-dark px-4 pb-4"
            >
              <h3
                data-testid={`issue-board-heading-${column.status}`}
                className="sticky top-0 z-[1] m-0 mb-2 pt-4 pb-2 bg-bg-dark text-base text-accent-bright"
              >
                {column.status === 'blocked' ? (
                  <button
                    type="button"
                    data-testid="issue-board-open-blocked-graph"
                    title="Show what blocks what"
                    onClick={(e) => {
                      e.stopPropagation();
                      setView('blocked');
                    }}
                    className="w-full m-0 p-0 bg-transparent border-0 text-left text-base text-accent-bright underline cursor-pointer"
                  >
                    {column.label} <span className="text-text-muted">({column.cards.length})</span>
                  </button>
                ) : (
                  <>
                    {column.label} <span className="text-text-muted">({column.cards.length})</span>
                  </>
                )}
              </h3>
              <ul className="m-0 p-0 list-none">
                {column.cards.map((card) => (
                  <li key={card.id} className="mb-4">
                    <button
                      type="button"
                      title={card.id}
                      data-card-id={card.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        selectCard(card.id);
                      }}
                      className="w-full text-left text-sm bg-bg border-2 border-border p-4 cursor-pointer hover:border-accent"
                      style={{ lineHeight: 1.3 }}
                    >
                      <span className="text-accent-bright">#{card.number} </span>
                      {card.title}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        {selected && (
          <div
            data-testid="issue-details"
            className="absolute inset-0 z-10 flex flex-col gap-[12px] border-2 border-border bg-bg-dark p-[12px] text-text overflow-y-auto box-border"
          >
            <div className="flex flex-col gap-[8px] w-full">
              <div className="text-sm" style={{ lineHeight: 1.2 }}>
                <span className="text-accent-bright">#{selected.number} </span>
                {selected.title}
              </div>
              <div className="text-xs text-text-muted">{issueDetailsLine(selected)}</div>
              {issueDetailSections(selected).map((section) =>
                section.collapsed ? (
                  <details key={section.label} className="text-xs">
                    <summary className="cursor-pointer text-text-muted">{section.label}</summary>
                    <div className="whitespace-pre-wrap">{section.text}</div>
                  </details>
                ) : (
                  <div key={section.label} className="text-xs">
                    <div className="text-text-muted">{section.label}</div>
                    <div className={`whitespace-pre-wrap ${section.missing ? 'text-red-400' : ''}`}>
                      {section.missing ? 'missing' : section.text}
                    </div>
                  </div>
                ),
              )}
            </div>
            <DecisionOptionsView cardId={selected.id} status={selected.status} />
            <div data-testid="issue-option-buttons" className="flex flex-col gap-[8px] w-full">
              {selected.details.decisions.flatMap((decision, questionIndex) => [
                <div key={`q-${decision.question}`} className="text-xs text-text-muted">
                  {decision.question}
                </div>,
                ...decision.options.map((option, optionIndex) => {
                  const optionKey = `${selected.id}-${questionIndex}-${optionIndex}`;
                  return (
                    <button
                      key={`${decision.question}-${option.label}`}
                      type="button"
                      data-testid="issue-option"
                      title="Ticks this answer on the issue on GitHub"
                      onClick={() => {
                        setSentOptionKey(optionKey);
                        transport.send({
                          type: 'tickIssueDecisionOption',
                          cardId: selected.id,
                          questionIndex,
                          optionIndex,
                        });
                      }}
                      className={`w-full min-h-[44px] text-left text-sm bg-bg border-2 px-[10px] py-[6px] cursor-pointer hover:border-accent ${option.recommended ? 'border-accent' : 'border-border'}`}
                    >
                      {sentOptionKey === optionKey && !option.ticked ? '[...] ' : ''}
                      {option.ticked ? '[x] ' : ''}
                      {option.label}
                    </button>
                  );
                }),
              ])}
            </div>
            <div className="flex-none flex gap-[8px] order-first self-end">
              <DecisionOptionsAskButton cardId={selected.id} status={selected.status} />
              <button
                type="button"
                data-testid="issue-open-github"
                aria-label="Open on GitHub"
                title="Open on GitHub"
                disabled={!isOpenableIssueUrl(selected.url)}
                onClick={() => window.open(selected.url, '_blank', 'noopener,noreferrer')}
                className="w-[65px] text-sm bg-bg border-2 border-border px-[4px] py-[4px] cursor-pointer hover:border-accent"
              >
                GitHub
              </button>
              {selected.details.pullRequestUrl &&
                isOpenableIssueUrl(selected.details.pullRequestUrl) && (
                  <button
                    type="button"
                    data-testid="issue-open-pr"
                    aria-label="Open the pull request"
                    title="Open the pull request"
                    onClick={() =>
                      window.open(selected.details.pullRequestUrl, '_blank', 'noopener,noreferrer')
                    }
                    className="w-[65px] text-sm bg-bg border-2 border-border px-[4px] py-[4px] cursor-pointer hover:border-accent"
                  >
                    PR
                  </button>
                )}
              <button
                type="button"
                data-testid="issue-details-close"
                aria-label="Close details"
                onClick={() => setSelectedId(null)}
                className="w-[65px] text-sm bg-bg border-2 border-border px-[4px] py-[4px] cursor-pointer hover:border-accent"
              >
                X
              </button>
              <button
                type="button"
                data-testid="issue-details-next"
                aria-label="Next issue"
                onClick={() => {
                  const next = nextIssueCardId(cards, selected.id);
                  if (!next) return;
                  selectCard(next);
                  document
                    .querySelector(`[data-card-id="${CSS.escape(next)}"]`)
                    ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                }}
                className="w-[65px] min-h-[44px] text-sm bg-bg border-2 border-border px-[4px] py-[4px] cursor-pointer hover:border-accent"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
