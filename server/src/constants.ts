// ── JSONL File Watching ─────────────────────────────────────
export const JSONL_POLL_INTERVAL_MS = 1000;
export const FILE_WATCHER_POLL_INTERVAL_MS = 500;
export const PROJECT_SCAN_INTERVAL_MS = 1000;

// ── Heuristic Agent Status Detection ────────────────────────
// These timers are the fallback when CLI hooks are not active
// (hookDelivered = false). When hooks are working, these are
// suppressed and the server receives instant events instead.
/** Delay before sending agentToolDone (prevents UI flicker on rapid tool transitions) */
export const TOOL_DONE_DELAY_MS = 300;
/** Heuristic: time after a non-exempt tool starts before showing permission bubble.
 *  Not used for teammates -- false positives on slow tools (WebFetch/WebSearch).
 *  Teammates rely on the lead's routed Notification(permission_prompt) hook. */
export const PERMISSION_TIMER_DELAY_MS = 7000;
/** Heuristic: silence duration before marking a text-only turn as complete */
export const TEXT_IDLE_DELAY_MS = 5000;
/** Heuristic: idle threshold for per-agent /clear detection (content check prevents stealing) */
export const CLEAR_IDLE_THRESHOLD_MS = 2000;

// ── External Session Detection ──────────────────────────────
/** Worktree sessions are not adopted: cwd contains this (forward slashes) */
export const WORKTREE_CWD_MARKER = '/.claude/worktrees/';
/** ...or the project-dir hash contains this (path separators become dashes) */
export const WORKTREE_PROJECT_DIR_MARKER = '--claude-worktrees-';
/** Picker run folders are not adopted either (pixel.py already draws those sessions under
 *  fixed names): cwd contains this (forward slashes) */
export const PICKER_CWD_MARKER = '/.cache/mac-picker/';
/** ...or the project-dir hash contains this ('/' and '.' become '-') */
export const PICKER_PROJECT_DIR_MARKER = '--cache-mac-picker-';
export const EXTERNAL_SCAN_INTERVAL_MS = 3000;
/** Only adopt JSONL files modified within this window */
export const EXTERNAL_ACTIVE_THRESHOLD_MS = 120_000; // 2 minutes
/** Remove external agents after this much inactivity */
// export const EXTERNAL_STALE_TIMEOUT_MS = 300_000; // 5 minutes - deprecated
export const EXTERNAL_STALE_CHECK_INTERVAL_MS = 30_000;
/** Cooldown after user closes an agent via X. Must be > EXTERNAL_ACTIVE_THRESHOLD_MS
 *  so the file's mtime becomes stale before the dismissal expires. */
export const DISMISSED_COOLDOWN_MS = 180_000; // 3 minutes

// ── Context Window Usage ────────────────────────────────────
/** Window size assumed until a transcript proves otherwise. Transcripts never
 *  state the model's context limit, so this is the floor, not the truth. */
export const DEFAULT_MAX_CONTEXT_TOKENS = 200_000;
/** Known window sizes, ascending. The smallest tier that fits the largest
 *  context observed so far wins; beyond the last tier we round up to a whole
 *  multiple of it, so an unknown future window still reads under 100%. */
export const CONTEXT_WINDOW_TIERS = [200_000, 1_000_000] as const;
/** How much of a transcript's tail to read when seeding an agent's context on
 *  adoption or restore. Comfortably more than one turn's worth of records. */
export const CONTEXT_SEED_TAIL_BYTES = 256 * 1024;

// ── Global Session Scanning ─────────────────────────────────
/** Only adopt global JSONL files larger than this (filters out empty/init-only sessions) */
export const GLOBAL_SCAN_ACTIVE_MIN_SIZE = 3_072; // 3KB
/** Only adopt global JSONL files modified within this window */
export const GLOBAL_SCAN_ACTIVE_MAX_AGE_MS = 600_000; // 10 minutes

// ── Directory Suggestions ───────────────────────────────────
/** How much of a session transcript is read to recover the working directory it
 *  records. The cwd sits on the first records, so the head is enough — whole
 *  transcripts run to megabytes and there is one per session on the machine. */
export const DIRECTORY_SUGGESTION_HEAD_BYTES = 8_192;
/** Transcripts tried per session directory before moving on. Every session in
 *  one directory shares a cwd (the directory name encodes it), so the extra
 *  attempts only cover empty or half-written files. */
export const DIRECTORY_SUGGESTION_FILES_PER_SESSION_DIR = 5;
/** Upper bound on suggestions returned, so a long agent history can't flood the
 *  Directory modal on a phone. The newest survive the cut — the list is ordered
 *  by when a session last ran there. */
export const DIRECTORY_SUGGESTION_LIMIT = 10;

// ── Display Truncation + Pixel Agents Server paths ──────────
// Centralized in core/src/constants.ts; re-exported here for back-compat.
export {
  BASH_COMMAND_DISPLAY_MAX_LENGTH,
  HOOK_API_PREFIX,
  HOOK_SCRIPTS_DIR,
  SERVER_JSON_DIR,
  SERVER_JSON_NAME,
  TASK_DESCRIPTION_DISPLAY_MAX_LENGTH,
  USAGE_API_PREFIX,
} from '../../core/src/constants.js';

// ── Multi-Server Discovery ──────────────────────────────────
/** Subdirectory (under SERVER_JSON_DIR) holding one registry entry per live
 *  server, so a hook event can fan out to every running instance instead of
 *  only the single legacy server.json pointer. See server/src/server.ts. */
export const SERVERS_DIR = 'servers';
/** Valid explicit TCP port range. Port 0 remains an internal-only signal for
 *  OS-assigned ephemeral binding and is never accepted from persisted records
 *  or the CLI's --port option. */
export const MIN_PORT = 1;
export const MAX_PORT = 65_535;
/** Format version stamped on every registry entry (both the per-server records
 *  and the legacy server.json). Bump on breaking field changes; additive
 *  fields (servesSpa, protocol itself) don't require a bump -- readers already
 *  tolerate unknown/missing fields (see ServerConfig.debugLog precedent). */
export const SERVER_REGISTRY_PROTOCOL_VERSION = 1;

// ── WebSocket close codes (application range 4000-4999) ────
/** The handshake's token is missing or wrong: the embedded `/ws` Bearer header,
 *  or the `?token=` query on `/terminal/:agentId` (an untokened standalone `/ws`
 *  still connects, unprivileged -- see wsAuth.ts). */
export const WS_CLOSE_UNAUTHORIZED = 4001;

/** Standalone mode: the handshake's Origin is not this server's own origin.
 *  WebSocket connects bypass CORS, so this is the only thing standing between
 *  a drive-by web page and the privileged client-message channel. */
export const WS_CLOSE_FORBIDDEN_ORIGIN = 4003;
/** Terminal socket: the agent has no PTY on this server (never spawned, or
 *  already exited). The route only ever attaches; it cannot start one. */
export const WS_CLOSE_NO_SESSION = 4004;

export const HOOK_EVENT_BUFFER_MS = 5_000;
/** Grace period after SessionEnd(reason=clear/resume) before triggering onSessionEnd.
 *  /clear and /resume fire SessionEnd then SessionStart within ms. This timeout is a
 *  safety net: if SessionStart never arrives (e.g. the CLI crashes mid-transition),
 *  the agent is cleaned up instead of staying as a zombie with pendingClear forever. */
export const SESSION_END_GRACE_MS = 2000;
export const MAX_HOOK_BODY_SIZE = 65_536; // 64KB
/** Body limit for POST /api/usage/:providerId. A status-line payload is a few KB. */
export const MAX_USAGE_BODY_SIZE = 32_768; // 32KB
/** Persisted last usage snapshot, under SERVER_JSON_DIR. */
export const USAGE_FILE_NAME = 'usage.json';
/** How often an open page refreshes usage by asking the provider's own CLI. */
export const USAGE_POLL_INTERVAL_MS = 60_000;
/** Ceiling of the exponential back-off after failed polls (30 min). */
export const USAGE_POLL_MAX_BACKOFF_MS = 30 * 60_000;
/** Hard limit on one poll (CLI launch + answer); past it the child is killed. */
export const USAGE_POLL_TIMEOUT_MS = 20_000;
/** Settings file handed to the polling CLI (disables hooks), under SERVER_JSON_DIR. */
export const USAGE_POLL_SETTINGS_FILE_NAME = 'usage-poll-settings.json';
/** Set to '0' to disable usage polling entirely (`--no-usage-poll`). */
export const USAGE_POLL_ENV = 'PIXEL_AGENTS_USAGE_POLL';

// ── Standalone Embedded Terminal ────────────────────────────
/** PTY module ids tried in order by the loader. @lydell/node-pty ships prebuilt
 *  binaries for all six platform/arch targets as optionalDependencies with no
 *  install scripts; official node-pty has no Linux prebuild and relies on
 *  install scripts that npm >=11.16 gates by default. Keeping a candidate LIST
 *  means anyone who prefers the Microsoft package can just install it.
 *  See docs/design/standalone-terminal.md. */
export const PTY_MODULE_CANDIDATES = ['@lydell/node-pty', 'node-pty'] as const;
/** Loopback hostnames. Used to warn when the server binds off-loopback, and
 *  always part of the privileged-Host allowlist (wsAuth.privilegedHostnames). */
export const LOOPBACK_HOSTNAMES = ['127.0.0.1', 'localhost', '::1'] as const;
/** Wildcard bind addresses: listen targets, never a name a browser sends as
 *  Host, so binding to one adds nothing to the privileged-Host allowlist. */
export const WILDCARD_HOSTNAMES = ['0.0.0.0', '::'] as const;

/** Scrollback lines the per-session headless-xterm mirror retains. Matches the
 *  browser's TERMINAL_SCROLLBACK_LINES so a reattach replays the same depth the
 *  client would have kept. Bounds the serialized replay snapshot. */
export const TERMINAL_MIRROR_SCROLLBACK_LINES = 5_000;
/** Terminal size used until the browser reports its real geometry. */
export const TERMINAL_DEFAULT_COLS = 80;
export const TERMINAL_DEFAULT_ROWS = 24;
/** TERM value exported into the PTY. */
export const TERMINAL_TERM_NAME = 'xterm-256color';
/** Grace period between SIGHUP and SIGKILL when disposing a PTY. */
export const TERMINAL_KILL_GRACE_MS = 2_000;
/** How long shutdown waits past the SIGKILL escalation for the exits to land. */
export const TERMINAL_SHUTDOWN_SLACK_MS = 1_000;
/** unavailableReason() when the operator opted out with --no-terminal. Shown
 *  verbatim as the disabled + Agent button's tooltip in the browser. */
export const TERMINAL_DISABLED_BY_FLAG_REASON = 'Terminal disabled with --no-terminal.';
/** terminalAvailability reason for an UNPRIVILEGED /ws client (no valid token,
 *  or a Host outside the allowlist): the PTY may work, but this connection may
 *  not open one. Launching an agent starts a shell as the operator, so it is
 *  gated exactly like the hooks toggle (wsAuth.standaloneHandshakeVerdict). */
export const TERMINAL_REQUIRES_TOKEN_REASON =
  'Open the URL the CLI printed (with its ?token=), at localhost or a name passed with --allowed-host, to launch agents from this browser.';
/** directoryRejected reason when the shared config write behind a Directory
 *  save or delete failed. The detail (permissions, disk full, ...) is on the
 *  host's console, where writeConfig logged it. */
export const DIRECTORY_WRITE_FAILED_REASON =
  "Couldn't save the change: writing ~/.pixel-agents/config.json failed (see the host's log).";
/** Standalone persists its server token here (mode 0600, beside server.json) so
 *  the tokened URL a browser bookmarked keeps working across restarts. The
 *  embedded (VS Code) server still mints a fresh token per process. */
export const STANDALONE_TOKEN_FILE_NAME = 'standalone-token';

// ── Layout/Config Persistence ──────────────────────────────
export const LAYOUT_FILE_DIR = '.pixel-agents';
export const LAYOUT_FILE_NAME = 'layout.json';
export const LAYOUT_FILE_POLL_INTERVAL_MS = 2000;
export const LAYOUT_REVISION_KEY = 'layoutRevision';
export const CONFIG_FILE_NAME = 'config.json';

// ── Avatar Customization ────────────────────────────────────
/** Number of pre-colored bundled character palettes (char_0.png–char_5.png).
 *  Mirrors `PALETTE_COUNT` in webview-ui/src/constants.ts; kept separate
 *  because the server has no DOM/sprite access and cannot import the webview
 *  constant. The two values must stay in sync. */
export const PALETTE_COUNT = 6;
/** Inclusive upper bound for a valid agent hue shift, in degrees. Used by
 *  clientMessageHandler to guard saveAgentSeats payloads from a remote or
 *  hand-edited source corrupting the stored values with out-of-range values. */
export const HUE_SHIFT_MAX_DEG = 360;

// ── Task tracker (planes and satellites in the sky) ──────────────────────────
/** How often GitHub is asked for pull request state while a page is open. */
export const TASKS_POLL_INTERVAL_MS = 60_000;
export const TASKS_POLL_TIMEOUT_MS = 20_000;
/** A merged task keeps flying this long before it leaves the sky. */
export const TASKS_MERGED_LINGER_MS = 30 * 60_000;
/** An unmerged task untouched this long is no longer on the board. */
export const TASKS_STALE_MS = 3 * 24 * 60 * 60_000;
export const TASKS_MAX = 8;
export const TASKS_POLL_ENV = 'PIXEL_AGENTS_TASKS_POLL';

// ── Issue board (the whiteboard's big view: one column per board Status) ──────
/** How often GitHub is asked for issues while a page is open. */
export const ISSUE_BOARD_POLL_INTERVAL_MS = 60_000;

/** Env var that turns the honeypot on: the port its decoy server listens on (unset = off). */
export const HONEYPOT_PORT_ENV = 'PIXEL_AGENTS_HONEYPOT_PORT';
/** Loopback only: a tunnel hostname pointed at this port is what makes the decoy public. */
export const HONEYPOT_BIND_HOST = '127.0.0.1';
/** Newest hits kept and sent. */
export const HONEYPOT_RECENT_MAX = 8;
/** Longest method, path or address kept from a request. */
export const HONEYPOT_FIELD_MAX_CHARS = 120;
/** One source with this many hits inside the window is an alarm (the village burns); fewer is
 *  scanner noise and only moves the counter. */
export const HONEYPOT_ALARM_HITS = 5;
export const HONEYPOT_ALARM_WINDOW_MS = 60_000;
/** Sources remembered for the alarm rule; the oldest is forgotten past this. */
export const HONEYPOT_SOURCES_MAX = 500;
/** Every hit is appended here, under ~/.pixel-agents; past the size cap it becomes `.1`. */
export const HONEYPOT_LOG_FILE = 'honeypot.log';
export const HONEYPOT_LOG_MAX_BYTES = 1_000_000;
/** Where the real app reports the requests its own guard refused (Bearer-authenticated). */
export const HONEYPOT_API_PATH = '/api/honeypot';
export const MAX_HONEYPOT_BODY_SIZE = 4096;
/** A probe that stalls this long is dropped. */
export const HONEYPOT_REQUEST_TIMEOUT_MS = 10_000;
export const ISSUE_BOARD_POLL_TIMEOUT_MS = 20_000;
/** A closed issue stays in the Done column this long. */
export const ISSUE_BOARD_DONE_LINGER_MS = 7 * 24 * 60 * 60_000;
/** How many open and how many closed issues one poll asks for, per repo. */
export const ISSUE_BOARD_OPEN_LIMIT = 200;
export const ISSUE_BOARD_CLOSED_LIMIT = 30;
export const ISSUE_BOARD_POLL_ENV = 'PIXEL_AGENTS_ISSUE_BOARD_POLL';

/** Cloud sessions (claude.ai/code) shown as working characters: refresh cadence while a page is open. */
export const CLOUD_SESSIONS_POLL_INTERVAL_MS = 30_000;
export const CLOUD_SESSIONS_POLL_TIMEOUT_MS = 25_000;
/** A cloud session that is idle (at its prompt) stays in the office this long after its last change. */
export const CLOUD_SESSIONS_IDLE_LINGER_MS = 10 * 60_000;
export const CLOUD_SESSIONS_MAX = 8;
export const CLOUD_SESSIONS_POLL_ENV = 'PIXEL_AGENTS_CLOUD_POLL';
/** Where a cloud session's page lives; the id already starts with `session_`. */
export const CLOUD_SESSION_URL_PREFIX = 'https://claude.ai/code/';

/** Auto-review switch (the blimp in the sky): the GitHub Actions repo variable it reads and sets. */
export const AUTO_REVIEW_VARIABLE = 'AUTO_REVIEW';
export const AUTO_REVIEW_ON_VALUE = 'on';
export const AUTO_REVIEW_OFF_VALUE = 'off';
export const AUTO_REVIEW_DEFAULT_REPO = 'maxgerashenko/prototypeRAG';
/** Overrides the repo (`owner/name`) whose variable the blimp switches. */
export const AUTO_REVIEW_REPO_ENV = 'PIXEL_AGENTS_AUTO_REVIEW_REPO';
export const AUTO_REVIEW_POLL_INTERVAL_MS = 60_000;
export const AUTO_REVIEW_TIMEOUT_MS = 20_000;
export const AUTO_REVIEW_POLL_ENV = 'PIXEL_AGENTS_AUTO_REVIEW_POLL';

/** GitHub limits gauge (the dish and the lamp mast): refresh cadence while a page is open. */
export const GITHUB_LIMITS_POLL_INTERVAL_MS = 60_000;
export const GITHUB_LIMITS_POLL_TIMEOUT_MS = 20_000;
export const GITHUB_LIMITS_POLL_ENV = 'PIXEL_AGENTS_GITHUB_LIMITS_POLL';
/** Overrides the included Actions minutes a month, for a plan the table below does not know. */
export const GITHUB_LIMITS_ACTIONS_INCLUDED_ENV = 'PIXEL_AGENTS_ACTIONS_INCLUDED_MINUTES';
/** Actions minutes a month that a GitHub plan includes (by `plan.name` from `gh api user`). */
export const GITHUB_ACTIONS_INCLUDED_MINUTES: Readonly<Record<string, number>> = {
  free: 2000,
  pro: 3000,
  team: 3000,
  enterprise: 50_000,
};
/** The enhanced-billing usage endpoint's API version. */
export const GITHUB_BILLING_API_VERSION = '2026-03-10';

/** Rules popup (data center): which folder to read, how often, and how much of a file to take. */
export const RULES_ROOT_ENV = 'PIXEL_AGENTS_RULES_ROOT';
export const RULES_POLL_ENV = 'PIXEL_AGENTS_RULES_POLL';
export const RULES_POLL_INTERVAL_MS = 30_000;
/** Folders (under the home directory) tried in order when the env var names none. */
export const RULES_ROOT_CANDIDATES: readonly string[] = [
  'Documents/GitHub/prototypeRAG',
  'GitHub/prototypeRAG',
  'prototypeRAG',
];
/** The optional tier config inside the root; the built-in default below is used when it is absent. */
export const RULES_CONFIG_FILE = '.pixel-agents/rules-tiers.json';
export const RULES_MAX_FILE_BYTES = 256 * 1024;
export const RULES_MAX_ITEMS = 500;
export const RULES_MAX_ENTRIES_PER_TIER = 12;
/** Built-in tier map (Max, 2026-12-13): long = standing rules, mid = plans and todo, short = live notes. */
export const RULES_DEFAULT_TIERS: Readonly<Record<'short' | 'mid' | 'long', readonly string[]>> = {
  short: ['.tmp/', 'tmp/agent-tasks/'],
  mid: ['plan/DECISIONS.md', 'plan/*.md', 'memory/todo.md', 'memory/done.md'],
  long: [
    'CLAUDE.md',
    'AGENTS.md',
    '.claude/agents/',
    '.claude/flows/',
    '.claude/skills/',
    'docs/office-control-rules.md',
  ],
};

/** Decision options: the local model that drafts options for a Decision card (an OpenAI-compatible server, e.g. LM Studio or Ollama). */
export const DECISION_MODEL_URL_ENV = 'PIXEL_AGENTS_DECISION_MODEL_URL';
export const DECISION_MODEL_NAME_ENV = 'PIXEL_AGENTS_DECISION_MODEL';
export const DECISION_MODEL_DEFAULT_URL = 'http://127.0.0.1:1234/v1';
/** The model asked for by name, so LM Studio loads it when another is in memory: the one that passed the
 *  Mac test (usable on every call, 4 to 6 s per card); the 35b models errored or would not load. */
export const DECISION_MODEL_DEFAULT_NAME = 'qwen3-coder-30b-a3b-instruct';
/** A local model can be slow to load; give it this long before giving up. */
export const DECISION_MODEL_TIMEOUT_MS = 120_000;
export const DECISION_MODEL_MAX_OPTIONS = 4;
/** The issue text sent to the model is cut to this many characters. */
export const DECISION_MODEL_PROMPT_MAX_CHARS = 6000;
export const DECISION_MODEL_MAX_STEPS = 5;
/** The skill the local model follows: this file under one of the user's Directories, or the path this variable names. */
export const DECISION_SKILL_PATH_ENV = 'PIXEL_AGENTS_DECISION_SKILL';
export const DECISION_SKILL_RELATIVE_PATH = '.claude/skills/decision-diagram/SKILL.md';
export const DECISION_SKILL_MAX_CHARS = 8000;

// ── Test runs (the e2e tower and the python substation in the forest) ──
export const TEST_RUNS_POLL_INTERVAL_MS = 3_000;
export const TEST_RUNS_POLL_TIMEOUT_MS = 5_000;
export const TEST_RUNS_POLL_ENV = 'PIXEL_AGENTS_TEST_RUNS_POLL';
/** Optional file any script may write: `{ "e2e": {"passed":n,"total":n}, "python": {...} }`. */
export const TEST_RUNS_PROGRESS_FILE = 'test-runs.json';
export const TEST_RUNS_MAX_PROCESSES = 6;
export const TEST_RUNS_MAX_FAILED = 12;
export const TEST_RUNS_COMMAND_MAX_CHARS = 120;
