import { describe, expect, it, vi } from 'vitest';

vi.mock('vscode', () => ({ window: { activeTerminal: undefined, terminals: [] } }));

import { isWorktreeSession } from '../src/fileWatcher.js';

describe('isWorktreeSession', () => {
  it('matches a worktree cwd', () => {
    expect(isWorktreeSession({ cwd: '/Users/me/repo/.claude/worktrees/issue-152' })).toBe(true);
  });
  it('matches a hashed project dir', () => {
    expect(
      isWorktreeSession({
        projectDir: '/home/me/.claude/projects/-Users-me-repo--claude-worktrees-issue-152',
      }),
    ).toBe(true);
  });
  it('does not match a normal dir', () => {
    expect(
      isWorktreeSession({
        cwd: '/Users/me/repo',
        projectDir: '/home/me/.claude/projects/-Users-me-repo',
      }),
    ).toBe(false);
    expect(isWorktreeSession({})).toBe(false);
  });
  it('normalises Windows paths', () => {
    expect(isWorktreeSession({ cwd: 'C:\\Users\\me\\repo\\.claude\\worktrees\\x' })).toBe(true);
    expect(
      isWorktreeSession({
        projectDir: 'C:\\Users\\me\\.claude\\projects\\C--repo--claude-worktrees-x',
      }),
    ).toBe(true);
  });
});
