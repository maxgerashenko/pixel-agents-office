import { describe, expect, it } from 'vitest';

import {
  boardStatusOfIssue,
  type GhIssue,
  type GhOpenPr,
  issueBoardFromIssues,
  IssueBoardTracker,
  openPrLinksByIssue,
} from '../src/issueBoardTracker.js';

const issue = (over: Partial<GhIssue>): GhIssue => ({
  number: 1,
  title: 't',
  url: 'https://github.com/o/r/issues/1',
  state: 'OPEN',
  labels: [],
  ...over,
});
const labels = (...names: string[]) => names.map((name) => ({ name }));

describe('boardStatusOfIssue', () => {
  it('follows the board sync: a closed issue is done, else the first flow label wins', () => {
    expect(boardStatusOfIssue(issue({}))).toBe('new');
    expect(boardStatusOfIssue(issue({ labels: labels('bug') }))).toBe('new');
    expect(boardStatusOfIssue(issue({ labels: labels('design') }))).toBe('needs_design');
    expect(boardStatusOfIssue(issue({ labels: labels('ready') }))).toBe('ready');
    expect(boardStatusOfIssue(issue({ labels: labels('Coding') }))).toBe('in_progress');
    expect(boardStatusOfIssue(issue({ labels: labels('coding', 'review') }))).toBe('in_review');
    expect(boardStatusOfIssue(issue({ labels: labels('review', 'blocked') }))).toBe('blocked');
    expect(boardStatusOfIssue(issue({ labels: labels('blocked', 'decision') }))).toBe(
      'needs_decision',
    );
    expect(boardStatusOfIssue(issue({ labels: labels('critical-decision') }))).toBe('new');
    expect(boardStatusOfIssue(issue({ labels: labels('blocked', 'minor-decision') }))).toBe(
      'blocked',
    );
    expect(boardStatusOfIssue(issue({ state: 'CLOSED', labels: labels('blocked') }))).toBe('done');
    expect(boardStatusOfIssue(issue({ labels: labels('ready', 'runs-on:person') }))).toBe('person');
    expect(boardStatusOfIssue(issue({ labels: labels('coding', 'runs-on:person') }))).toBe(
      'in_progress',
    );
    expect(boardStatusOfIssue(issue({ labels: labels('blocked', 'status:stale') }))).toBe('new');
    expect(boardStatusOfIssue(issue({ labels: labels('stale', 'ready') }))).toBe('new');
    expect(boardStatusOfIssue(issue({ labels: labels('decision', 'stale') }))).toBe('new');
    expect(boardStatusOfIssue(issue({ labels: labels('decision', 'blocked') }))).toBe(
      'needs_decision',
    );
  });
});

describe('progress of a card', () => {
  const now = Date.parse('2026-11-26T12:00:00Z');
  const progressOf = (over: Partial<GhIssue>) =>
    issueBoardFromIssues([issue(over)], now)[0].progress;

  it('needs design: writing the plan until a plan file exists, then ready for review', () => {
    const labelsNeedsDesign = labels('design');
    expect(progressOf({ labels: labelsNeedsDesign })).toBe('writing_plan');
    expect(progressOf({ labels: labelsNeedsDesign, hasPlanFile: true })).toBe('plan_ready');
  });

  it('in progress: coding until its pull request has checks running or is in review', () => {
    const labelsInProgress = labels('coding');
    expect(progressOf({ labels: labelsInProgress })).toBe('coding');
    expect(progressOf({ labels: labelsInProgress, pullRequestStage: 'plan' })).toBe('coding');
    expect(progressOf({ labels: labelsInProgress, pullRequestStage: 'coding' })).toBe('coding');
    expect(progressOf({ labels: labelsInProgress, pullRequestStage: 'tests' })).toBe('testing');
    expect(progressOf({ labels: labelsInProgress, pullRequestStage: 'review' })).toBe('testing');
  });

  it('other statuses carry no progress', () => {
    expect(progressOf({ labels: labels('ready') })).toBeUndefined();
    expect(progressOf({ labels: labels('review') })).toBeUndefined();
    expect(progressOf({ labels: labels('decision') })).toBeUndefined();
  });
});

describe('issueBoardFromIssues', () => {
  const now = Date.parse('2026-11-26T12:00:00Z');

  it('keeps every open issue and only recently closed ones', () => {
    const cards = issueBoardFromIssues(
      [
        issue({ number: 5, labels: labels('coding') }),
        issue({ number: 6, state: 'CLOSED', closedAt: '2026-11-25T12:00:00Z' }),
        issue({ number: 7, state: 'CLOSED', closedAt: '2026-11-01T12:00:00Z' }),
      ],
      now,
    );
    expect(cards.map((c) => [c.number, c.status])).toEqual([
      [5, 'in_progress'],
      [6, 'done'],
    ]);
  });

  it('names each card by its repo and number, read from the issue url', () => {
    const [card] = issueBoardFromIssues(
      [issue({ number: 42, url: 'https://github.com/max/proto/issues/42' })],
      now,
    );
    expect(card).toEqual({
      id: 'max/proto#42',
      number: 42,
      title: 't',
      status: 'new',
      url: 'https://github.com/max/proto/issues/42',
      details: expect.any(Object),
    });
  });
});

describe('IssueBoardTracker', () => {
  it('reads each directory once, drops duplicates and broadcasts only on change', async () => {
    const sent: unknown[] = [];
    const store = { broadcast: (m: unknown) => sent.push(m) };
    const tracker = new IssueBoardTracker(store as never, {
      now: () => Date.parse('2026-11-26T12:00:00Z'),
      dirs: () => ['/a', '/a', '/b'],
      fetchIssues: async (dir) => (dir === '/b' ? null : [issue({ number: 3 })]),
    });
    await tracker.poll();
    await tracker.poll();
    expect(sent).toEqual([
      {
        type: 'issueBoardUpdate',
        issues: [
          {
            id: 'o/r#3',
            number: 3,
            title: 't',
            status: 'new',
            url: 'https://github.com/o/r/issues/1',
            details: expect.any(Object),
          },
        ],
      },
    ]);
    tracker.dispose();
  });
});

describe('issueBoardFromIssues details', () => {
  it('puts the sections of the body on the card, with the decision options', () => {
    const [card] = issueBoardFromIssues(
      [
        issue({
          body: '## Done when\nit ships\n\n## Decision needed\n**Q?**\n- [ ] A (recommended)\n- [ ] B\n',
        }),
      ],
      0,
    );
    expect(card.details?.doneWhen).toBe('it ships');
    expect(card.details?.decisions?.[0].options).toHaveLength(2);
  });

  it('gives a card with no body empty details, never undefined sections', () => {
    const [card] = issueBoardFromIssues([issue({})], 0);
    expect(card.details?.beforeAfter).toBe('');
    expect(card.details?.decisions).toEqual([]);
  });
});

describe('pull request link on a card', () => {
  it('carries the pull request page in the details, and none when there is no pull request', () => {
    const url = 'https://github.com/o/r/pull/7';
    const [withPr] = issueBoardFromIssues([issue({ pullRequestUrl: url })], 0);
    expect(withPr.details?.pullRequestUrl).toBe(url);
    const [without] = issueBoardFromIssues([issue({})], 0);
    expect(without.details?.pullRequestUrl).toBeUndefined();
  });

  it('links an issue to the newest open pull request that closes it', () => {
    const pr = (number: number, closes: number[]) =>
      ({
        number,
        url: `https://github.com/o/r/pull/${number}`,
        title: 't',
        headRefName: 'b',
        state: 'OPEN',
        isDraft: true,
        closingIssuesReferences: closes.map((n) => ({ number: n })),
      }) as unknown as GhOpenPr;
    const links = openPrLinksByIssue([pr(9, [1]), pr(4, [1, 2])]);
    expect(links.get(1)?.url).toBe('https://github.com/o/r/pull/9');
    expect(links.get(2)?.url).toBe('https://github.com/o/r/pull/4');
    expect(links.get(3)).toBeUndefined();
  });
});

describe('IssueBoardTracker.tickDecisionOption', () => {
  const body = '## Decision needed\n**Q?**\n- [ ] A\n- [ ] B\n';
  const makeTracker = (calls: { args: string[]; stdin?: string }[], viewBody: string | null) =>
    new IssueBoardTracker({ broadcast: () => {} } as never, {
      dirs: () => [],
      fetchIssues: async () => [],
      runGh: async (args, stdin) => {
        calls.push({ args, stdin });
        return args[1] === 'view' ? JSON.stringify({ body: viewBody }) : '';
      },
    });

  it('reads the body, writes it back with the option ticked, for the card repo', async () => {
    const calls: { args: string[]; stdin?: string }[] = [];
    const ok = await makeTracker(calls, body).tickDecisionOption('o/r#7', 0, 1);
    expect(ok).toBe(true);
    expect(calls[0].args).toEqual(['issue', 'view', '7', '--repo', 'o/r', '--json', 'body']);
    expect(calls[1].args).toEqual(['issue', 'edit', '7', '--repo', 'o/r', '--body-file', '-']);
    expect(calls[1].stdin).toBe('## Decision needed\n**Q?**\n- [ ] A\n- [x] B\n');
  });

  it('refuses a malformed card id without calling gh', async () => {
    const calls: { args: string[]; stdin?: string }[] = [];
    expect(await makeTracker(calls, body).tickDecisionOption('--evil#7', 0, 0)).toBe(false);
    expect(await makeTracker(calls, body).tickDecisionOption('o/r#x', 0, 0)).toBe(false);
    expect(calls).toEqual([]);
  });

  it('does not edit when the option does not exist', async () => {
    const calls: { args: string[]; stdin?: string }[] = [];
    expect(await makeTracker(calls, body).tickDecisionOption('o/r#7', 0, 5)).toBe(false);
    expect(calls.length).toBe(1);
  });
});

describe('IssueBoardTracker.chooseDecisionOption', () => {
  const modelReply = (count: number) =>
    JSON.stringify({
      choices: [
        {
          message: {
            content: JSON.stringify({
              summary: 'Pick a cache',
              options: Array.from({ length: count }, (_, i) => ({
                label: `made up ${i}`,
                does: 'does it',
                cost: 'a day',
                recommended: i === 0,
              })),
            }),
          },
        },
      ],
    });
  const setUp = async (issueBody: string, optionCount: number) => {
    const calls: { args: string[]; stdin?: string }[] = [];
    const sent: Record<string, unknown>[] = [];
    const tracker = new IssueBoardTracker({ broadcast: (m: never) => sent.push(m) } as never, {
      dirs: () => ['/repo'],
      fetchIssues: async () => [
        {
          number: 7,
          title: 'Cache',
          url: 'https://github.com/o/r/issues/7',
          state: 'OPEN',
          labels: [{ name: 'decision' }],
          body: issueBody,
        },
      ],
      runGh: async (args, stdin) => {
        calls.push({ args, stdin });
        return args[1] === 'view' ? JSON.stringify({ body: issueBody }) : '';
      },
      decisionModel: { baseUrl: 'http://x/v1', model: '' },
      decisionFetch: async () => new Response(modelReply(optionCount)),
    });
    await tracker.poll();
    await tracker.generateDecisionOptions('o/r#7');
    return { tracker, calls, sent };
  };
  const last = (sent: Record<string, unknown>[]) => sent[sent.length - 1];

  it("ticks the issue's own box when the options are its answers", async () => {
    const body = '## Open questions\n**Which cache?**\n- [ ] Redis (recommended)\n- [ ] Memory\n';
    const { tracker, calls, sent } = await setUp(body, 2);
    expect(last(sent).fromIssue).toBe(true);
    expect((last(sent).options as { label: string }[]).map((o) => o.label)).toEqual([
      'Redis',
      'Memory',
    ]);
    expect(await tracker.chooseDecisionOption('o/r#7', 1)).toBe(true);
    const edit = calls.find((c) => c.args[1] === 'edit');
    expect(edit?.stdin).toBe(
      '## Open questions\n**Which cache?**\n- [ ] Redis (recommended)\n- [x] Memory\n',
    );
    expect(last(sent).chosen).toBe(1);
  });

  it('writes made-up options into the issue with the tapped one ticked', async () => {
    const { tracker, calls, sent } = await setUp('## Scope\nserver\n', 3);
    expect(last(sent).fromIssue).toBe(false);
    expect(await tracker.chooseDecisionOption('o/r#7', 2)).toBe(true);
    const edit = calls.find((c) => c.args[1] === 'edit');
    expect(edit?.stdin).toBe(
      [
        '## Scope',
        'server',
        '',
        '## Open questions',
        '**Pick a cache**',
        '- [ ] made up 0: does it. Cost: a day (recommended)',
        '- [ ] made up 1: does it. Cost: a day',
        '- [x] made up 2: does it. Cost: a day',
        '',
      ].join('\n'),
    );
  });

  it('keeps made-up options apart when the model changed the number of answers', async () => {
    const body = '## Open questions\n**Which cache?**\n- [ ] Redis\n- [ ] Memory\n';
    const { sent } = await setUp(body, 3);
    expect(last(sent).fromIssue).toBe(false);
  });

  it('refuses an option that was never sent, and reports a failed write', async () => {
    const { tracker, calls, sent } = await setUp('no section', 2);
    expect(await tracker.chooseDecisionOption('o/r#7', 9)).toBe(false);
    expect(await tracker.chooseDecisionOption('o/r#8', 0)).toBe(false);
    expect(calls.filter((c) => c.args[1] === 'edit')).toEqual([]);
    const failing = new IssueBoardTracker({ broadcast: () => {} } as never, {
      dirs: () => [],
      fetchIssues: async () => [],
      runGh: async () => null,
    });
    expect(await failing.chooseDecisionOption('o/r#7', 0)).toBe(false);
    expect(last(sent).chooseError).toBeUndefined();
  });
});
