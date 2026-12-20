import { execFile } from 'child_process';
import { readdirSync } from 'fs';
import { join } from 'path';

import type { AgentStateStore } from './agentStateStore.js';
import { readConfig } from './configPersistence.js';
import {
  ISSUE_BOARD_CLOSED_LIMIT,
  ISSUE_BOARD_DONE_LINGER_MS,
  ISSUE_BOARD_OPEN_LIMIT,
  ISSUE_BOARD_POLL_ENV,
  ISSUE_BOARD_POLL_INTERVAL_MS,
  ISSUE_BOARD_POLL_TIMEOUT_MS,
} from './constants.js';
import {
  alignWithOffered,
  askLocalModel,
  type ChatFetch,
  type DecisionModelConfig,
  type GeneratedDecision,
  optionLineForIssue,
  readDecisionSkill,
} from './decisionOptions.js';
import {
  type DecisionQuestion,
  decisionsOfSection,
  sectionsOfIssueBody,
  tickDecisionOption,
  withAnsweredQuestion,
} from './issueBodySections.js';
import { type GhPr, stageOfPr, type TaskStage } from './taskTracker.js';

/** The board's Status columns, left to right. */
export const ISSUE_BOARD_STATUSES = [
  'new',
  'needs_design',
  'ready',
  'in_progress',
  'in_review',
  'needs_decision',
  'person',
  'blocked',
  'done',
] as const;
export type IssueBoardStatus = (typeof ISSUE_BOARD_STATUSES)[number];

/**
 * Flow labels in priority order: the first one an open issue carries is its column. The same
 * order as prototypeRAG's scripts/project_board_status_sync.py, which sets the GitHub board from
 * these labels, so the office and the board agree.
 */
const FLOW_LABEL_TO_STATUS_IN_PRIORITY_ORDER: ReadonlyArray<[string, IssueBoardStatus]> = [
  // Stale issues have no office column: hidden like New, as on the board's Ready/Coding counts.
  // Stale wins over decision: an outdated issue is not worth answering (as on the board).
  ['status:stale', 'new'],
  ['stale', 'new'],
  ['decision', 'needs_decision'],
  ['blocked', 'blocked'],
  ['review', 'in_review'],
  ['coding', 'in_progress'],
  ['ready', 'ready'],
  ['design', 'needs_design'],
];

/** What the agent is doing on a card, for the sky: set only for needs design and in progress. */
export const ISSUE_PROGRESSES = ['writing_plan', 'plan_ready', 'coding', 'testing'] as const;
export type IssueProgress = (typeof ISSUE_PROGRESSES)[number];

export interface IssueBoardCard {
  /** `owner/repo#number`. */
  id: string;
  number: number;
  title: string;
  status: IssueBoardStatus;
  url: string;
  progress?: IssueProgress;
  details: IssueBoardCardDetails;
}

/** The parts of the issue body the expanded card shows; '' for a section the issue lacks. */
export interface IssueBoardCardDetails {
  labels: string[];
  beforeAfter: string;
  doneWhen: string;
  blockedBy: string;
  scope: string;
  verify: string;
  decisions: DecisionQuestion[];
  pullRequestStage?: TaskStage;
  /** Web page of the open pull request that fixes this issue; the newest when several do. */
  pullRequestUrl?: string;
}

/** The fields of `gh issue list --json ...` this reads. */
export interface GhIssue {
  number: number;
  title: string;
  url: string;
  state: 'OPEN' | 'CLOSED';
  labels: { name: string }[];
  closedAt?: string | null;
  body?: string;
  /** Added by the tracker, not by `gh`: the stage of the open pull request that fixes this issue. */
  pullRequestStage?: TaskStage;
  /** Added by the tracker, not by `gh`: the web page of that pull request. */
  pullRequestUrl?: string;
  /** Added by the tracker: a plan file `plan/feature-<number>-*.md` exists in the repo. */
  hasPlanFile?: boolean;
}

/** Pure: the board column an issue belongs in. */
export function boardStatusOfIssue(issue: GhIssue): IssueBoardStatus {
  if (issue.state === 'CLOSED') return 'done';
  const labelNames = new Set(issue.labels.map((label) => label.name.toLowerCase()));
  for (const [flowLabel, status] of FLOW_LABEL_TO_STATUS_IN_PRIORITY_ORDER) {
    if (!labelNames.has(flowLabel)) continue;
    // A ready issue only a person can do waits in the board's Person column.
    if (status === 'ready' && labelNames.has('runs-on:person')) return 'person';
    return status;
  }
  // A cost-, legal-, critical- or minor-decision label alone is not Decision: the board sync only
  // reads the plain `decision` label, so the office must too or its count drifts from the board.
  return 'new';
}

/** Pure: what the agent is doing on an open issue, or undefined when the status has no such split. */
function progressOfIssue(issue: GhIssue, status: IssueBoardStatus): IssueProgress | undefined {
  if (status === 'needs_design') return issue.hasPlanFile ? 'plan_ready' : 'writing_plan';
  if (status === 'in_progress') {
    const testing = ['tests', 'review', 'ready_to_merge'];
    return testing.includes(issue.pullRequestStage ?? '') ? 'testing' : 'coding';
  }
  return undefined;
}

/** `owner/repo` from an issue's web page, or null when the url is not a GitHub issue. */
function repoOfIssueUrl(url: string): string | null {
  const match = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/issues\/\d+$/.exec(url);
  return match ? match[1] : null;
}

/** Pure: what the expanded card shows for an issue. */
function detailsOfIssue(issue: GhIssue): IssueBoardCardDetails {
  const sections = sectionsOfIssueBody(issue.body);
  return {
    labels: issue.labels.map((label) => label.name),
    beforeAfter: sections.beforeAfter,
    doneWhen: sections.doneWhen,
    blockedBy: sections.blockedBy,
    scope: sections.scope,
    verify: sections.verify,
    decisions: decisionsOfSection(sections.decisionNeeded),
    ...(issue.pullRequestStage ? { pullRequestStage: issue.pullRequestStage } : {}),
    ...(issue.pullRequestUrl ? { pullRequestUrl: issue.pullRequestUrl } : {}),
  };
}

/** Pure: the cards for one repo's issues at `now`; closed issues only while recently closed. */
export function issueBoardFromIssues(issues: GhIssue[], now: number): IssueBoardCard[] {
  const cards: IssueBoardCard[] = [];
  for (const issue of issues) {
    if (issue.state === 'CLOSED') {
      const closedAt = Date.parse(issue.closedAt ?? '');
      if (!Number.isFinite(closedAt) || now - closedAt > ISSUE_BOARD_DONE_LINGER_MS) continue;
    }
    const repo = repoOfIssueUrl(issue.url);
    if (repo === null) continue;
    const status = boardStatusOfIssue(issue);
    const progress = progressOfIssue(issue, status);
    cards.push({
      id: `${repo}#${issue.number}`,
      number: issue.number,
      title: issue.title,
      status,
      url: issue.url,
      details: detailsOfIssue(issue),
      ...(progress ? { progress } : {}),
    });
  }
  return cards;
}

function runGhIssueList(
  dir: string,
  state: 'open' | 'closed',
  limit: number,
): Promise<GhIssue[] | null> {
  return new Promise((resolve) => {
    execFile(
      'gh',
      [
        'issue',
        'list',
        '--state',
        state,
        '--limit',
        String(limit),
        '--json',
        'number,title,url,state,labels,closedAt,body',
      ],
      { cwd: dir, timeout: ISSUE_BOARD_POLL_TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => {
        if (err) {
          console.warn(`[Pixel Agents] gh issue list failed in ${dir}: ${err.message}`);
          resolve(null);
          return;
        }
        try {
          const parsed = JSON.parse(stdout) as unknown;
          resolve(Array.isArray(parsed) ? (parsed as GhIssue[]) : null);
        } catch {
          resolve(null);
        }
      },
    );
  });
}

export type GhOpenPr = GhPr & { closingIssuesReferences?: { number: number }[] };

/** Pure: per issue number, the stage and web page of the open pull request that fixes it; the newest wins. */
export function openPrLinksByIssue(
  openPrs: GhOpenPr[],
): Map<number, { stage: TaskStage; url?: string }> {
  const links = new Map<number, { stage: TaskStage; url?: string }>();
  for (const pr of [...openPrs].sort((a, b) => a.number - b.number)) {
    for (const ref of pr.closingIssuesReferences ?? [])
      links.set(ref.number, { stage: stageOfPr(pr), url: pr.url });
  }
  return links;
}

function runGh(args: string[], stdin?: string): Promise<string | null> {
  return new Promise((resolve) => {
    const child = execFile(
      'gh',
      args,
      { timeout: ISSUE_BOARD_POLL_TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => {
        if (err) console.warn(`[Pixel Agents] gh ${args[0]} ${args[1]} failed: ${err.message}`);
        resolve(err ? null : stdout);
      },
    );
    if (stdin !== undefined) child.stdin?.end(stdin);
  });
}

function runGhOpenPrList(dir: string): Promise<GhOpenPr[]> {
  return new Promise((resolve) => {
    execFile(
      'gh',
      [
        'pr',
        'list',
        '--state',
        'open',
        '--limit',
        '100',
        '--json',
        'number,title,url,headRefName,state,isDraft,changedFiles,files,reviewDecision,reviewRequests,statusCheckRollup,closingIssuesReferences',
      ],
      { cwd: dir, timeout: ISSUE_BOARD_POLL_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024 },
      (err, stdout) => {
        try {
          const parsed = err ? null : (JSON.parse(stdout) as unknown);
          resolve(Array.isArray(parsed) ? (parsed as GhOpenPr[]) : []);
        } catch {
          resolve([]);
        }
      },
    );
  });
}

/** Issue numbers that have a plan file `plan/feature-<number>-*.md` in the repo at `dir`. */
function issueNumbersWithPlanFile(dir: string): Set<number> {
  try {
    const numbers = readdirSync(join(dir, 'plan')).flatMap((name) => {
      const match = /^feature-(\d+)-.*\.md$/.exec(name);
      return match ? [Number(match[1])] : [];
    });
    return new Set(numbers);
  } catch {
    return new Set();
  }
}

/**
 * Asks `gh` for the open and recently closed issues of the repo at `dir`, each marked with the
 * stage of the pull request that fixes it and whether its plan file exists; null when unavailable.
 */
async function fetchIssues(dir: string): Promise<GhIssue[] | null> {
  const [open, closed, openPrs] = await Promise.all([
    runGhIssueList(dir, 'open', ISSUE_BOARD_OPEN_LIMIT),
    runGhIssueList(dir, 'closed', ISSUE_BOARD_CLOSED_LIMIT),
    runGhOpenPrList(dir),
  ]);
  if (open === null) return null;
  const planned = issueNumbersWithPlanFile(dir);
  const links = openPrLinksByIssue(openPrs);
  const enriched = open.map((issue) => ({
    ...issue,
    pullRequestStage: links.get(issue.number)?.stage,
    pullRequestUrl: links.get(issue.number)?.url,
    hasPlanFile: planned.has(issue.number),
  }));
  return [...enriched, ...(closed ?? [])];
}

export interface IssueBoardTrackerOptions {
  now?: () => number;
  /** Repo directories to read (default: the user's Directories). */
  dirs?: () => string[];
  fetchIssues?: (dir: string) => Promise<GhIssue[] | null>;
  intervalMs?: number;
  /** Runs `gh <args>` (optional stdin) and returns stdout, null on failure. */
  runGh?: (args: string[], stdin?: string) => Promise<string | null>;
  /** Local model settings and transport for decision options (default: env + fetch). */
  decisionModel?: DecisionModelConfig;
  decisionFetch?: ChatFetch;
}

/**
 * Keeps the whiteboard's issue board fresh. While at least one page is open it asks GitHub
 * (through the user's own `gh`) every `ISSUE_BOARD_POLL_INTERVAL_MS` and broadcasts
 * `issueBoardUpdate` when the board changed.
 */
export class IssueBoardTracker {
  private latest: IssueBoardCard[] = [];
  /** Per card: the options last sent to the offices, which a `chooseDecisionOption` picks from. */
  private readonly drafts = new Map<
    string,
    { decision: GeneratedDecision; usedSkill: boolean; questionIndex?: number }
  >();
  private timer: NodeJS.Timeout | null = null;
  private viewers = 0;
  private inFlight = false;
  private disposed = false;
  private readonly now: () => number;
  private readonly dirs: () => string[];
  private readonly fetchIssues: (dir: string) => Promise<GhIssue[] | null>;
  private readonly intervalMs: number;
  private readonly runGh: (args: string[], stdin?: string) => Promise<string | null>;
  private readonly decisionModel?: DecisionModelConfig;
  private readonly decisionFetch?: ChatFetch;

  constructor(
    private readonly store: Pick<AgentStateStore, 'broadcast'>,
    opts: IssueBoardTrackerOptions = {},
  ) {
    this.now = opts.now ?? Date.now;
    this.dirs = opts.dirs ?? (() => readConfig().directories.map((d) => d.path));
    this.fetchIssues = opts.fetchIssues ?? fetchIssues;
    this.intervalMs = opts.intervalMs ?? ISSUE_BOARD_POLL_INTERVAL_MS;
    this.runGh = opts.runGh ?? runGh;
    this.decisionModel = opts.decisionModel;
    this.decisionFetch = opts.decisionFetch;
  }

  currentMessage(): Record<string, unknown> {
    return { type: 'issueBoardUpdate', issues: this.latest };
  }

  /**
   * Ticks one decision option in the issue body on GitHub (the repo comes from the card id
   * `owner/repo#number`). The repo's decision-tick workflow then applies the answer. True when
   * the body was changed.
   */
  async tickDecisionOption(
    cardId: string,
    questionIndex: number,
    optionIndex: number,
  ): Promise<boolean> {
    const match = /^([\w.-]+\/[\w.-]+)#(\d+)$/.exec(cardId);
    if (!match) return false;
    const [, repo, number] = match;
    const viewed = await this.runGh(['issue', 'view', number, '--repo', repo, '--json', 'body']);
    if (viewed === null) return false;
    let body: string;
    try {
      body = (JSON.parse(viewed) as { body?: string }).body ?? '';
    } catch {
      return false;
    }
    const next = tickDecisionOption(body, questionIndex, optionIndex);
    if (next === null) return false;
    const written = await this.runGh(
      ['issue', 'edit', number, '--repo', repo, '--body-file', '-'],
      next,
    );
    if (written === null) return false;
    void this.poll();
    return true;
  }

  /**
   * Asks the local model for options for the card and broadcasts `decisionOptionsGenerated`
   * (ok with the options, or an error line). Asking never touches GitHub.
   */
  async generateDecisionOptions(cardId: string): Promise<void> {
    const card = this.latest.find((c) => c.id === cardId);
    if (!card) {
      this.store.broadcast({
        type: 'decisionOptionsGenerated',
        cardId,
        error: 'Card not on the board',
      });
      return;
    }
    const skill = readDecisionSkill(this.dirs());
    // The first question the issue asks that has no tick yet: its answers are the options.
    const questionIndex = card.details.decisions.findIndex(
      (question) => !question.options.some((option) => option.ticked),
    );
    const asked = questionIndex >= 0 ? card.details.decisions[questionIndex] : undefined;
    const offered = asked && {
      question: asked.question,
      options: asked.options.map((option) => option.label),
    };
    try {
      const answer = await askLocalModel(
        {
          number: card.number,
          title: card.title,
          labels: card.details.labels,
          beforeAfter: card.details.beforeAfter,
          doneWhen: card.details.doneWhen,
          blockedBy: card.details.blockedBy,
          scope: card.details.scope,
          offered,
        },
        this.decisionModel,
        this.decisionFetch,
        skill,
      );
      const { decision, fromIssue } = alignWithOffered(answer, offered);
      this.drafts.set(cardId, {
        decision,
        usedSkill: skill !== undefined,
        questionIndex: fromIssue ? questionIndex : undefined,
      });
      this.broadcastDraft(cardId);
    } catch (err) {
      this.drafts.delete(cardId);
      this.store.broadcast({
        type: 'decisionOptionsGenerated',
        cardId,
        error: err instanceof Error ? err.message : 'Local model failed',
      });
    }
  }

  private broadcastDraft(cardId: string, outcome: { chosen?: number; chooseError?: string } = {}) {
    const draft = this.drafts.get(cardId);
    if (!draft) return;
    this.store.broadcast({
      type: 'decisionOptionsGenerated',
      cardId,
      ...draft.decision,
      usedSkill: draft.usedSkill,
      fromIssue: draft.questionIndex !== undefined,
      ...outcome,
    });
  }

  /**
   * Decides the card with option `optionIndex` of the options last sent for it: ticks the issue's
   * own box when the options came from the issue, else writes them into the issue as a new
   * question with this one ticked. Broadcasts the options again with `chosen` or `chooseError`.
   */
  async chooseDecisionOption(cardId: string, optionIndex: number): Promise<boolean> {
    const draft = this.drafts.get(cardId);
    if (!draft || !draft.decision.options[optionIndex]) return false;
    const written =
      draft.questionIndex !== undefined
        ? await this.tickDecisionOption(cardId, draft.questionIndex, optionIndex)
        : await this.editIssueBody(cardId, (body) =>
            withAnsweredQuestion(
              body,
              draft.decision.summary || 'Which option?',
              draft.decision.options.map(optionLineForIssue),
              optionIndex,
            ),
          );
    this.broadcastDraft(
      cardId,
      written ? { chosen: optionIndex } : { chooseError: 'Could not write the answer to GitHub' },
    );
    return written;
  }

  /** Reads the issue body, applies `change` (null = leave it) and writes it back; true when written. */
  private async editIssueBody(
    cardId: string,
    change: (body: string) => string | null,
  ): Promise<boolean> {
    const match = /^([\w.-]+\/[\w.-]+)#(\d+)$/.exec(cardId);
    if (!match) return false;
    const [, repo, number] = match;
    const viewed = await this.runGh(['issue', 'view', number, '--repo', repo, '--json', 'body']);
    if (viewed === null) return false;
    let body: string;
    try {
      body = (JSON.parse(viewed) as { body?: string }).body ?? '';
    } catch {
      return false;
    }
    const next = change(body);
    if (next === null) return false;
    const written = await this.runGh(
      ['issue', 'edit', number, '--repo', repo, '--body-file', '-'],
      next,
    );
    if (written === null) return false;
    void this.poll();
    return true;
  }

  addViewer(): () => void {
    if (this.disposed) return () => {};
    this.viewers++;
    if (this.viewers === 1) this.schedule(0);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.viewers--;
      if (this.viewers === 0 && this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
    };
  }

  dispose(): void {
    this.disposed = true;
    this.viewers = 0;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule(ms: number): void {
    if (process.env[ISSUE_BOARD_POLL_ENV] === '0') return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.poll();
    }, ms);
  }

  async poll(): Promise<void> {
    if (this.inFlight || this.disposed) return;
    this.inFlight = true;
    try {
      const cards: IssueBoardCard[] = [];
      for (const dir of new Set(this.dirs())) {
        const issues = await this.fetchIssues(dir);
        if (issues) cards.push(...issueBoardFromIssues(issues, this.now()));
      }
      const seen = new Set<string>();
      const issues = cards.filter((card) => !seen.has(card.id) && seen.add(card.id));
      if (JSON.stringify(issues) !== JSON.stringify(this.latest)) {
        this.latest = issues;
        this.store.broadcast(this.currentMessage());
      }
    } finally {
      this.inFlight = false;
      if (!this.disposed && this.viewers > 0) this.schedule(this.intervalMs);
    }
  }
}
