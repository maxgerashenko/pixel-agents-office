import { describe, expect, it } from 'vitest';

import type { AgentStateStore } from '../src/agentStateStore.js';
import {
  autoReviewError,
  autoReviewRepo,
  AutoReviewTracker,
  type GhResult,
  parseAutoReview,
} from '../src/autoReviewTracker.js';

const ok = (stdout: string): GhResult => ({ ok: true, stdout, stderr: '' });
const fail = (stderr: string): GhResult => ({ ok: false, stdout: '', stderr });

describe('parseAutoReview', () => {
  it('is on only for the on value, whatever its case', () => {
    expect(parseAutoReview(ok('on\n'))).toBe('on');
    expect(parseAutoReview(ok('ON'))).toBe('on');
    expect(parseAutoReview(ok('off\n'))).toBe('off');
    expect(parseAutoReview(ok('true'))).toBe('off');
    expect(parseAutoReview(ok(''))).toBe('off');
  });

  it('reads a variable that does not exist as off, and any other failure as unknown', () => {
    expect(parseAutoReview(fail('variable AUTO_REVIEW was not found'))).toBe('off');
    expect(parseAutoReview(fail('HTTP 404: Not Found'))).toBe('off');
    expect(parseAutoReview(fail('spawn gh ENOENT'))).toBe('unknown');
    expect(parseAutoReview(fail('HTTP 403: Resource not accessible'))).toBe('unknown');
  });
});

describe('autoReviewRepo', () => {
  it('uses the default unless the environment names an owner/name', () => {
    expect(autoReviewRepo({})).toBe('maxgerashenko/prototypeRAG');
    expect(autoReviewRepo({ PIXEL_AGENTS_AUTO_REVIEW_REPO: 'me/flows' })).toBe('me/flows');
    expect(autoReviewRepo({ PIXEL_AGENTS_AUTO_REVIEW_REPO: '--repo x' })).toBe(
      'maxgerashenko/prototypeRAG',
    );
  });
});

describe('autoReviewError', () => {
  it('names the missing permission', () => {
    expect(
      autoReviewError(fail('HTTP 403: Resource not accessible by personal access token')),
    ).toMatch(/Variables write permission/);
    expect(autoReviewError(fail('spawn gh ENOENT'))).toMatch(/not installed/);
    expect(autoReviewError(fail(''))).toMatch(/could not change/);
  });
});

describe('AutoReviewTracker', () => {
  function trackerWith(gh: { value: string | null; setOk: boolean }): {
    tracker: AutoReviewTracker;
    sent: Record<string, unknown>[];
    sets: string[];
  } {
    const sent: Record<string, unknown>[] = [];
    const sets: string[] = [];
    const store = {
      broadcast: (m: Record<string, unknown>) => sent.push(m),
    } as unknown as AgentStateStore;
    const tracker = new AutoReviewTracker(store, {
      gh: {
        get: async () => (gh.value === null ? fail('boom') : ok(gh.value)),
        set: async (value) => {
          sets.push(value);
          if (!gh.setOk) return fail('HTTP 403: Resource not accessible');
          gh.value = value;
          return ok('');
        },
      },
    });
    return { tracker, sent, sets };
  }

  it('broadcasts the value GitHub holds, once per change', async () => {
    const gh = { value: 'on', setOk: true };
    const { tracker, sent } = trackerWith(gh);
    await tracker.poll();
    await tracker.poll();
    expect(sent).toEqual([{ type: 'autoReviewUpdate', state: 'on', pending: false }]);
    gh.value = 'off';
    await tracker.poll();
    expect(sent.at(-1)).toEqual({ type: 'autoReviewUpdate', state: 'off', pending: false });
  });

  it('a tap sets the variable, shows pending, then the value read back', async () => {
    const { tracker, sent, sets } = trackerWith({ value: 'off', setOk: true });
    await tracker.poll();
    await tracker.set(true);
    expect(sets).toEqual(['on']);
    expect(sent.slice(1)).toEqual([
      { type: 'autoReviewUpdate', state: 'off', pending: true },
      { type: 'autoReviewUpdate', state: 'on', pending: false },
    ]);
    await tracker.set(false);
    expect(sets).toEqual(['on', 'off']);
    expect(sent.at(-1)).toEqual({ type: 'autoReviewUpdate', state: 'off', pending: false });
  });

  it('a refused tap keeps the real position and says why', async () => {
    const { tracker, sent } = trackerWith({ value: 'off', setOk: false });
    await tracker.poll();
    await tracker.set(true);
    expect(sent.at(-1)).toEqual({
      type: 'autoReviewUpdate',
      state: 'off',
      pending: false,
      error: expect.stringMatching(/Variables write permission/),
    });
    // the refusal is not replayed to an office that connects later
    expect(tracker.currentMessage()).toEqual({
      type: 'autoReviewUpdate',
      state: 'off',
      pending: false,
    });
  });

  it('ignores a second tap while one is being applied', async () => {
    const { tracker, sets } = trackerWith({ value: 'off', setOk: true });
    const first = tracker.set(true);
    await tracker.set(false);
    await first;
    expect(sets).toEqual(['on']);
  });
});
