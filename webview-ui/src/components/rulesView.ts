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
      { name: 'session.log', size: '1 KB', note: 'What this session is doing right now' },
      { name: 'agent-tasks/', size: '6 specs', note: 'Per-task specs the pickers work from' },
      { name: 'standalone-state.json', size: '42 agents', note: 'Live agents and their seats' },
    ],
  },
  {
    id: 'mid',
    drive: 'SSD',
    title: 'Mid term',
    capacity: 8,
    entries: [
      { name: 'plan/feature-*.md', size: 'plans', note: 'One plan per feature or issue' },
      { name: 'plan/DECISIONS.md', size: '525 rows', note: 'DEC and OPEN decisions' },
      { name: 'memory/todo.md', size: '3 KB', note: 'Open checklist for the project' },
      { name: 'memory/done.md', size: '2 KB', note: 'What was finished' },
    ],
  },
  {
    id: 'long',
    drive: 'ARCHIVE',
    title: 'Long term',
    capacity: 8,
    entries: [
      { name: 'CLAUDE.md', size: '43 KB', note: '22 sections of standing rules' },
      { name: 'AGENTS.md', size: '4 KB', note: 'Rules for any coding agent' },
      { name: '.claude/agents/', size: '10 roles', note: 'Who each agent is and may use' },
      { name: '.claude/flows/', size: '5 flows', note: 'Step-by-step procedures' },
      { name: '.claude/skills/', size: '12 skills', note: 'Reusable how-tos' },
      { name: 'docs/office-control-rules.md', size: '10 rules', note: 'How the office is run' },
    ],
  },
];

/** 0..1: how full a tier is. */
export function tierFill(tier: RulesTier): number {
  return Math.min(1, tier.entries.length / tier.capacity);
}
