/**
 * The data center's rules view: the agent rules in three memory tiers, shown like a computer's
 * storage. The entries are SAMPLE data taken from the files found on Max's Mac, until he says which
 * files the real view should read; a tier fills as its entry count nears its capacity.
 */
export type RulesTierId = 'short' | 'mid' | 'long';

export interface RulesEntry {
  name: string;
  /** How big the entry is, as a computer would list it. */
  size: string;
  /** One line of what it holds. */
  note: string;
  /** What is inside it, as a list: its rules, skills, roles, flows, specs or log lines. */
  items: string[];
}

export interface RulesTier {
  id: RulesTierId;
  /** The computer part the tier plays. */
  drive: string;
  title: string;
  /** Entry count the bar counts up to. */
  capacity: number;
  entries: RulesEntry[];
}

export const RULES_TIERS: readonly RulesTier[] = [
  {
    id: 'short',
    drive: 'RAM',
    title: 'Short term',
    capacity: 6,
    entries: [
      {
        name: 'session.log',
        size: '1 KB',
        note: 'What this session is doing right now',
        items: [
          'Started: pick the next issue',
          'Ran: npm run test:webview',
          'Opened PR 161 as a draft',
          'Waiting on CI',
        ],
      },
      {
        name: 'agent-tasks/',
        size: '6 specs',
        note: 'Per-task specs the pickers work from',
        items: [
          'issue-157-usage-dashboard.md',
          'issue-158-attack-log.md',
          'issue-159-dish-tap.md',
          'issue-161-rules-popup.md',
          'issue-162-sample.md',
          'issue-163-sample.md',
        ],
      },
      {
        name: 'standalone-state.json',
        size: '42 agents',
        note: 'Live agents and their seats',
        items: ['42 web agents', '4 areas', '72 furniture', '59 area mappings'],
      },
    ],
  },
  {
    id: 'mid',
    drive: 'SSD',
    title: 'Mid term',
    capacity: 8,
    entries: [
      {
        name: 'plan/feature-*.md',
        size: 'plans',
        note: 'One plan per feature or issue',
        items: [
          'feature-usage-dashboard.md',
          'feature-attack-log.md',
          'feature-data-center.md',
          'issue-161-rules-popup.md',
        ],
      },
      {
        name: 'plan/DECISIONS.md',
        size: '525 rows',
        note: 'DEC and OPEN decisions',
        items: [
          'DEC-01 Seats are computer seats only',
          'DEC-02 Rest on benches away from computers',
          'DEC-03 Areas are work areas',
          'OPEN-12 Area for the research agent',
          '525 rows in total',
        ],
      },
      {
        name: 'memory/todo.md',
        size: '3 KB',
        note: 'Open checklist for the project',
        items: [
          'Move item priority to a table',
          'Wire the rules view to real files',
          'Verify the horizon houses log',
        ],
      },
      {
        name: 'memory/done.md',
        size: '2 KB',
        note: 'What was finished',
        items: [
          'Data center building',
          'Usage dashboard from the dish',
          'Attack log from the village',
        ],
      },
    ],
  },
  {
    id: 'long',
    drive: 'ARCHIVE',
    title: 'Long term',
    capacity: 8,
    entries: [
      {
        name: 'CLAUDE.md',
        size: '43 KB',
        note: '22 sections of standing rules',
        items: [
          'Current decisions to respect',
          'Ask before submitting',
          'Merge commands (Max, 2026-11-27)',
          'No AI attribution',
          '22 sections in total',
        ],
      },
      {
        name: 'AGENTS.md',
        size: '4 KB',
        note: 'Rules for any coding agent',
        items: [
          'How to run the tests',
          'Commit and PR rules',
          'Where things live',
          'Do not touch generated files',
        ],
      },
      {
        name: '.claude/agents/',
        size: '10 roles',
        note: 'Who each agent is and may use',
        items: [
          'fable_ORCHESTRATOR',
          'sonnet_REVIEW',
          'sonnet_CODE',
          'haiku_LOOKUP',
          'qwen_CODE',
          'and 5 more',
        ],
      },
      {
        name: '.claude/flows/',
        size: '5 flows',
        note: 'Step-by-step procedures',
        items: [
          'agent-flows.md',
          'picked-task.md',
          'decision-analyst.md',
          'rnd-task.md',
          'architecture-discussions.md',
        ],
      },
      {
        name: '.claude/skills/',
        size: '12 skills',
        note: 'Reusable how-tos',
        items: [
          'task-splitter',
          'ux-check',
          'babysit-pr',
          'plan-feature',
          'review-diff',
          'and 7 more',
        ],
      },
      {
        name: 'docs/office-control-rules.md',
        size: '10 rules',
        note: 'How the office is run',
        items: [
          '1 One office, one server',
          '2 The token is a secret',
          '3 View mode is read-only',
          'and 7 more rules',
        ],
      },
    ],
  },
];
