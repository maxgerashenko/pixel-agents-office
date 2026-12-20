import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

import {
  askLocalModel,
  decisionModelConfig,
  decisionPrompt,
  decisionSystemPrompt,
  parseDecision,
  readDecisionSkill,
} from '../src/decisionOptions.js';

const card = {
  number: 7,
  title: 'Pick a cache',
  labels: ['decision'],
  beforeAfter: 'slow -> fast',
  doneWhen: '',
  blockedBy: '',
  scope: '',
};

const reply = JSON.stringify({
  summary: 'Choose a cache.',
  options: [
    { label: 'Redis', does: 'shared cache', cost: 'one more service', recommended: true },
    { label: 'In memory', does: 'per process', cost: 'cold starts', recommended: true },
    { label: 'Park it', does: 'nothing', cost: 'stays slow' },
  ],
});

describe('parseDecision', () => {
  it('reads fenced JSON and keeps only the first recommendation', () => {
    const d = parseDecision('```json\n' + reply + '\n```');
    expect(d?.options.map((o) => o.recommended)).toEqual([true, false, false]);
    expect(d?.summary).toBe('Choose a cache.');
  });
  it('rejects junk and single-option answers', () => {
    expect(parseDecision('no json')).toBeNull();
    expect(parseDecision('{"options":[{"label":"a"}]}')).toBeNull();
    expect(parseDecision('{"options":"x"}')).toBeNull();
  });
  it('caps at four options', () => {
    const many = { options: Array.from({ length: 7 }, (_, i) => ({ label: `o${i}` })) };
    expect(parseDecision(JSON.stringify(many))?.options).toHaveLength(4);
  });
});

describe('parseDecision diagram', () => {
  const withSteps = (extra: object) => JSON.stringify({ ...JSON.parse(reply), ...extra });
  it('reads boxes, clears the last arrow and keeps a valid break', () => {
    const d = parseDecision(
      withSteps({
        steps: [{ label: 'User', arrow: 'asks' }, 'Bot', { label: 'Tools', arrow: 'x' }],
        breaksAt: 1,
        breakNote: '0 of 4 tool calls',
      }),
    );
    expect(d?.steps).toEqual([
      { label: 'User', arrow: 'asks' },
      { label: 'Bot', arrow: '' },
      { label: 'Tools', arrow: '' },
    ]);
    expect(d?.breaksAt).toBe(1);
    expect(d?.breakNote).toBe('0 of 4 tool calls');
  });
  it('drops a diagram of one box and an out-of-range break, keeping the options', () => {
    expect(parseDecision(withSteps({ steps: ['only'] }))?.steps).toBeUndefined();
    const d = parseDecision(withSteps({ steps: ['a', 'b'], breaksAt: 9, breakNote: 'n' }));
    expect(d?.breaksAt).toBeUndefined();
    expect(d?.breakNote).toBeUndefined();
    expect(d?.options).toHaveLength(3);
  });
});

describe('askLocalModel', () => {
  const config = { baseUrl: 'http://x/v1', model: '' };
  const ok = async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: reply } }] }));
  it('posts the prompt and parses the answer', async () => {
    let url = '';
    let body = '';
    const d = await askLocalModel(card, config, async (u, init) => {
      url = u;
      body = String(init.body);
      return ok();
    });
    expect(url).toBe('http://x/v1/chat/completions');
    expect(body).toContain('Pick a cache');
    expect(body).not.toContain('"model"');
    expect(d.options).toHaveLength(3);
  });
  it('explains an unreachable model and a bad status', async () => {
    await expect(
      askLocalModel(card, config, async () => {
        throw new Error('ECONNREFUSED');
      }),
    ).rejects.toThrow('not reachable');
    await expect(
      askLocalModel(card, config, async () => new Response('', { status: 500 })),
    ).rejects.toThrow('500');
  });
  it('prompt carries the issue text as data', () => {
    expect(decisionPrompt(card).user).toContain('slow -> fast');
  });
});

describe('decision skill', () => {
  const repoWithSkill = (text: string) => {
    const dir = mkdtempSync(join(tmpdir(), 'skill-'));
    mkdirSync(join(dir, '.claude/skills/decision-diagram'), { recursive: true });
    writeFileSync(join(dir, '.claude/skills/decision-diagram/SKILL.md'), text);
    return dir;
  };
  it('reads the first Directory that has the skill, without its front matter', () => {
    const dir = repoWithSkill('---\nname: decision-diagram\n---\n\n# Decision diagram\nRules.');
    expect(readDecisionSkill(['/nope', dir], {})).toBe('# Decision diagram\nRules.');
    expect(readDecisionSkill(['/nope'], {})).toBeUndefined();
  });
  it('an env path wins over the Directories', () => {
    const dir = repoWithSkill('from dir');
    const other = join(mkdtempSync(join(tmpdir(), 'skill-')), 'S.md');
    writeFileSync(other, 'from env');
    expect(readDecisionSkill([dir], { PIXEL_AGENTS_DECISION_SKILL: other })).toBe('from env');
  });
  it('the skill replaces the built-in rules and the JSON contract stays', () => {
    const withSkill = decisionSystemPrompt('MY SKILL TEXT');
    expect(withSkill).toContain('MY SKILL TEXT');
    expect(withSkill).toContain('Reply with JSON only');
    expect(withSkill).not.toContain('You help a busy person decide');
    expect(decisionSystemPrompt()).toContain('You help a busy person decide');
  });
  it('the skill reaches the model', async () => {
    let body = '';
    await askLocalModel(
      card,
      { baseUrl: 'http://x/v1', model: '' },
      async (_u, init) => {
        body = String(init.body);
        return new Response(JSON.stringify({ choices: [{ message: { content: reply } }] }));
      },
      'MY SKILL TEXT',
    );
    expect(body).toContain('MY SKILL TEXT');
  });
});

describe('decisionModelConfig', () => {
  it('asks for the tested model by name unless the environment says otherwise', () => {
    expect(decisionModelConfig({}).model).toBe('qwen3-coder-30b-a3b-instruct');
    expect(decisionModelConfig({ PIXEL_AGENTS_DECISION_MODEL: 'other' }).model).toBe('other');
    expect(decisionModelConfig({ PIXEL_AGENTS_DECISION_MODEL: '' }).model).toBe('');
  });
});
