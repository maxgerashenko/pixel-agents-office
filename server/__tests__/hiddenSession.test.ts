import { describe, expect, it, vi } from 'vitest';

vi.mock('vscode', () => ({ window: { activeTerminal: undefined, terminals: [] } }));

import { isHiddenSession } from '../src/fileWatcher.js';

describe('isHiddenSession', () => {
  it('matches a worktree cwd', () => {
    expect(isHiddenSession({ cwd: '/Users/me/repo/.claude/worktrees/issue-152' })).toBe(true);
  });
  it('matches a hashed project dir', () => {
    expect(
      isHiddenSession({
        projectDir: '/home/me/.claude/projects/-Users-me-repo--claude-worktrees-issue-152',
      }),
    ).toBe(true);
  });
  it('does not match a normal dir', () => {
    expect(
      isHiddenSession({
        cwd: '/Users/me/repo',
        projectDir: '/home/me/.claude/projects/-Users-me-repo',
      }),
    ).toBe(false);
    expect(isHiddenSession({})).toBe(false);
  });
  it('normalises Windows paths', () => {
    expect(isHiddenSession({ cwd: 'C:\\Users\\me\\repo\\.claude\\worktrees\\x' })).toBe(true);
    expect(
      isHiddenSession({
        projectDir: 'C:\\Users\\me\\.claude\\projects\\C--repo--claude-worktrees-x',
      }),
    ).toBe(true);
  });
  it('matches a picker run cwd and its hashed project dir', () => {
    expect(isHiddenSession({ cwd: '/Users/me/.cache/mac-picker/cloud/workspaces/issue-152' })).toBe(
      true,
    );
    expect(isHiddenSession({ cwd: '/Users/me/.cache/mac-picker/cloud/workspaces/plan' })).toBe(
      true,
    );
    expect(
      isHiddenSession({
        projectDir:
          '/home/me/.claude/projects/-Users-me--cache-mac-picker-cloud-workspaces-issue-152',
      }),
    ).toBe(true);
    expect(isHiddenSession({ cwd: 'C:\\Users\\me\\.cache\\mac-picker\\x' })).toBe(true);
  });
  it('keeps synthetic office characters visible', () => {
    expect(isHiddenSession({ cwd: '/Users/me/.pixel-agents/office/cloud_sonnet_CODE_1' })).toBe(
      false,
    );
    expect(
      isHiddenSession({
        projectDir: '/home/me/.claude/projects/-Users-me--pixel-agents-office-cloud-sonnet-CODE-1',
      }),
    ).toBe(false);
  });
});
