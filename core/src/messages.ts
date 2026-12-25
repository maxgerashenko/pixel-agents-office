/**
 * AUTO-GENERATED FROM core/asyncapi.yaml. DO NOT EDIT MANUALLY.
 *
 * Run `npm run asyncapi:generate` to regenerate.
 *
 * Source of truth: the yaml at core/asyncapi.yaml.
 * Editors and clients in any language can consume the spec directly.
 */

export type ServerMessage =
  | ProviderCapabilities
  | AgentCreated
  | AgentClosed
  | AgentSelected
  | ExistingAgents
  | AgentStatus
  | AgentToolStart
  | AgentToolDone
  | AgentToolsClear
  | AgentToolPermission
  | AgentToolPermissionClear
  | AgentReaction
  | SubagentToolStart
  | SubagentToolDone
  | SubagentClear
  | SubagentToolPermission
  | AgentTeamInfo
  | AgentContextUsage
  | UsageUpdate
  | TasksUpdate
  | CloudSessionsUpdate
  | GithubLimitsUpdate
  | TestRunsUpdate
  | RulesUpdate
  | AutoReviewUpdate
  | DecisionOptionsGenerated
  | IssueBoardUpdate
  | HoneypotUpdate
  | LayoutLoaded
  | FurnitureAssetsLoaded
  | CharacterSpritesLoaded
  | PetSpritesLoaded
  | FloorTilesLoaded
  | WallTilesLoaded
  | CarpetTilesLoaded
  | OfficeAccess
  | SettingsLoaded
  | BypassPermissionsUpdated
  | HooksStatus
  | HooksConsentRequest
  | ExternalAssetDirectoriesUpdated
  | AreaMappingsLoaded
  | DirectoriesLoaded
  | DirectorySaved
  | DirectoryRejected
  | DirectorySuggestions
  | TerminalAvailability
  | TerminalSessionOpened
  | TerminalSessionClosed
  | AgentDiagnostics;

export type ClientMessage =
  | WebviewReady
  | LaunchAgent
  | FocusAgent
  | CloseAgent
  | SaveAgentSeats
  | SaveLayout
  | SetSoundEnabled
  | SetLastSeenVersion
  | SetAlwaysShowLabels
  | SetGhostHeadlessAgents
  | SetHooksEnabled
  | HooksConsentResponse
  | SetHooksInfoShown
  | SetWatchAllSessions
  | ExportLayout
  | ImportLayout
  | OpenSessionsFolder
  | AddExternalAssetDirectory
  | RemoveExternalAssetDirectory
  | SaveAreaMappings
  | SetShowAreas
  | SetShowHoneypotStatus
  | SetBypassPermissions
  | SetAutoReview
  | SetShowHostDirectories
  | SaveDirectory
  | RemoveDirectory
  | RequestDirectorySuggestions
  | RequestDiagnostics
  | TickIssueDecisionOption
  | GenerateDecisionOptions
  | ChooseDecisionOption;

export interface ProviderCapabilities {
  type: 'providerCapabilities';
  readingTools: string[];
  subagentToolNames: string[];
}

export interface AgentCreated {
  type: 'agentCreated';
  id: number;
  directoryName?: string;
  isExternal?: boolean;
  palette?: number;
  hueShift?: number;
}

export interface AgentClosed {
  type: 'agentClosed';
  id: number;
}

export interface AgentSelected {
  type: 'agentSelected';
  id: number;
}

export interface ExistingAgents {
  type: 'existingAgents';
  agents: number[];
  agentMeta: Record<string, AgentSeatMeta>;
  directoryNames: Record<string, string>;
  externalAgents: Record<string, boolean>;
}

export interface AgentSeatMeta {
  palette?: number;
  hueShift?: number;
  seatId?: string;
}

export interface AgentStatus {
  type: 'agentStatus';
  id: number;
  status: AgentActivityStatus;
  awaitingInput?: boolean;
}

export type AgentActivityStatus = 'active' | 'waiting';

export interface AgentToolStart {
  type: 'agentToolStart';
  id: number;
  toolId: string;
  status: string;
  toolName?: string;
  permissionActive?: boolean;
  runInBackground?: boolean;
  isTeammateSpawn?: boolean;
}

export interface AgentToolDone {
  type: 'agentToolDone';
  id: number;
  toolId: string;
}

export interface AgentToolsClear {
  type: 'agentToolsClear';
  id: number;
}

export interface AgentToolPermission {
  type: 'agentToolPermission';
  id: number;
}

export interface AgentToolPermissionClear {
  type: 'agentToolPermissionClear';
  id: number;
}

export interface AgentReaction {
  type: 'agentReaction';
  id: number;
  reaction: AgentReactionKind;
}

export type AgentReactionKind = 'pass' | 'fail';

export interface SubagentToolStart {
  type: 'subagentToolStart';
  id: number;
  parentToolId: string;
  toolId: string;
  status: string;
}

export interface SubagentToolDone {
  type: 'subagentToolDone';
  id: number;
  parentToolId: string;
  toolId: string;
}

export interface SubagentClear {
  type: 'subagentClear';
  id: number;
  parentToolId: string;
}

export interface SubagentToolPermission {
  type: 'subagentToolPermission';
  id: number;
  parentToolId: string;
}

export interface AgentTeamInfo {
  type: 'agentTeamInfo';
  id: number;
  teamName?: string;
  agentName?: string;
  isTeamLead?: boolean;
  leadAgentId?: number;
  teamUsesTmux?: boolean;
}

export interface AgentContextUsage {
  type: 'agentContextUsage';
  id: number;
  contextTokens: number;
  maxContextTokens: number;
}

export interface UsageUpdate {
  type: 'usageUpdate';
  providerId: string;
  fiveHour?: UsageWindow;
  sevenDay?: UsageWindow;
  sevenDayFable?: UsageWindow;
  updatedAt: number;
}

export interface UsageWindow {
  usedPercentage: number;
  resetsAt: number;
}

export interface TasksUpdate {
  type: 'tasksUpdate';
  tasks: TaskInfo[];
}

export interface TaskInfo {
  id: string;
  title: string;
  stage: AnonymousSchema_84;
  url?: string;
}

export type AnonymousSchema_84 =
  'plan' | 'coding' | 'tests' | 'review' | 'ready_to_merge' | 'merged';

export interface CloudSessionsUpdate {
  type: 'cloudSessionsUpdate';
  sessions: CloudSessionInfo[];
}

export interface CloudSessionInfo {
  id: string;
  title: string;
  state: AnonymousSchema_90;
  repo?: string;
  url?: string;
}

export type AnonymousSchema_90 = 'working' | 'permission' | 'idle';

export interface GithubLimitsUpdate {
  type: 'githubLimitsUpdate';
  tracking: boolean;
  actions?: GithubLimit;
  api?: GithubLimit;
}

export interface GithubLimit {
  used: number;
  limit: number;
  resetsAt?: number;
}

export interface TestRunsUpdate {
  type: 'testRunsUpdate';
  e2e: TestRunKind;
  python: TestRunKind;
}

export interface TestRunKind {
  running: number;
  processes?: TestRunProcess[];
  failed?: string[];
  passed?: number;
  total?: number;
}

export interface TestRunProcess {
  pid: number;
  command: string;
  elapsed: string;
}

export interface RulesUpdate {
  type: 'rulesUpdate';
  found: boolean;
  tiers: RulesTier[];
}

export interface RulesTier {
  id: AnonymousSchema_111;
  entries: RulesEntry[];
}

export type AnonymousSchema_111 = 'short' | 'mid' | 'long';

export interface RulesEntry {
  name: string;
  size: string;
  note: string;
  items: string[];
}

export interface AutoReviewUpdate {
  type: 'autoReviewUpdate';
  state: AnonymousSchema_119;
  pending: boolean;
  error?: string;
}

export type AnonymousSchema_119 = 'on' | 'off' | 'unknown';

export interface DecisionOptionsGenerated {
  type: 'decisionOptionsGenerated';
  cardId: string;
  summary?: string;
  options?: GeneratedDecisionOption[];
  steps?: DecisionDiagramStep[];
  breaksAt?: number;
  breakNote?: string;
  usedSkill?: boolean;
  fromIssue?: boolean;
  chosen?: number;
  chooseError?: string;
  error?: string;
}

export interface GeneratedDecisionOption {
  label: string;
  does: string;
  cost: string;
  recommended: boolean;
}

export interface DecisionDiagramStep {
  label: string;
  arrow: string;
}

export interface IssueBoardUpdate {
  type: 'issueBoardUpdate';
  issues: IssueBoardCard[];
}

export interface IssueBoardCard {
  id: string;
  number: number;
  title: string;
  status: IssueBoardStatus;
  url: string;
  progress?: IssueBoardProgress;
  details: AnonymousSchema_146;
}

export type IssueBoardStatus =
  | 'new'
  | 'needs_design'
  | 'ready'
  | 'in_progress'
  | 'in_review'
  | 'needs_decision'
  | 'person'
  | 'blocked'
  | 'done';

export type IssueBoardProgress = 'writing_plan' | 'plan_ready' | 'coding' | 'testing';

export interface AnonymousSchema_146 {
  labels: string[];
  beforeAfter: string;
  doneWhen: string;
  blockedBy: string;
  scope: string;
  verify: string;
  pullRequestStage?: string;
  pullRequestUrl?: string;
  decisions: AnonymousSchema_157[];
}

export interface AnonymousSchema_157 {
  question: string;
  options: AnonymousSchema_160[];
}

export interface AnonymousSchema_160 {
  label: string;
  recommended: boolean;
  ticked: boolean;
}

export interface HoneypotUpdate {
  type: 'honeypotUpdate';
  active: boolean;
  hits: number;
  alarms: number;
  sinceLastAlarmMs: number;
  recent: HoneypotHit[];
}

export interface HoneypotHit {
  method: string;
  path: string;
  source: string;
  origin: AnonymousSchema_173;
  alarm: boolean;
  ageMs: number;
}

export type AnonymousSchema_173 = 'decoy' | 'app';

export interface LayoutLoaded {
  type: 'layoutLoaded';
  layout: Record<string, any> | null;
  wasReset?: boolean;
}

export interface FurnitureAssetsLoaded {
  type: 'furnitureAssetsLoaded';
  catalog: FurnitureAssetMessage[];
  sprites: Record<string, string[][]>;
}

export interface FurnitureAssetMessage {
  id: string;
  name: string;
  label: string;
  category: string;
  file: string;
  width: number;
  height: number;
  footprintW: number;
  footprintH: number;
  isDesk: boolean;
  canPlaceOnWalls: boolean;
  groupId?: string;
  canPlaceOnSurfaces?: boolean;
  backgroundTiles?: number;
  orientation?: string;
  state?: string;
  mirrorSide?: boolean;
  rotationScheme?: string;
  animationGroup?: string;
  frame?: number;
}

export interface CharacterSpritesLoaded {
  type: 'characterSpritesLoaded';
  characters: CharacterSpriteSet[];
}

export interface CharacterSpriteSet {
  down: string[][][];
  up: string[][][];
  right: string[][][];
}

export interface PetSpritesLoaded {
  type: 'petSpritesLoaded';
  pets: PetSpriteFrameSet[];
  petNames: string[];
  petKinds?: string[];
}

export interface PetSpriteFrameSet {
  walkDown: string[][][];
  idleDown: string[][][];
  walkUp: string[][][];
  idleUp: string[][][];
  walkRight: string[][][];
}

export interface FloorTilesLoaded {
  type: 'floorTilesLoaded';
  sprites: string[][][];
}

export interface WallTilesLoaded {
  type: 'wallTilesLoaded';
  sets: string[][][][];
}

export interface CarpetTilesLoaded {
  type: 'carpetTilesLoaded';
  sets: string[][][][];
}

export interface OfficeAccess {
  type: 'officeAccess';
  readOnly: boolean;
}

export interface SettingsLoaded {
  type: 'settingsLoaded';
  soundEnabled: boolean;
  lastSeenVersion: string;
  extensionVersion: string;
  watchAllSessions: boolean;
  alwaysShowLabels: boolean;
  ghostHeadlessAgents: boolean;
  hooksEnabled: boolean;
  hooksInfoShown: boolean;
  externalAssetDirectories: string[];
  showAreas: boolean;
  showHoneypotStatus?: boolean;
  bypassPermissions: boolean;
  showHostDirectories: boolean;
}

export interface BypassPermissionsUpdated {
  type: 'bypassPermissionsUpdated';
  enabled: boolean;
}

export interface HooksStatus {
  type: 'hooksStatus';
  providerId: string;
  installed: boolean;
}

export interface HooksConsentRequest {
  type: 'hooksConsentRequest';
  providerId: string;
  headline: string;
  disclosure: string;
}

export interface ExternalAssetDirectoriesUpdated {
  type: 'externalAssetDirectoriesUpdated';
  dirs: string[];
}

export interface AreaMappingsLoaded {
  type: 'areaMappingsLoaded';
  mappings: Record<string, string[]>;
}

export interface DirectoriesLoaded {
  type: 'directoriesLoaded';
  directories: Directory[];
}

export interface Directory {
  name: string;
  path: string;
  source: DirectorySource;
}

export type DirectorySource = 'user' | 'host';

export interface DirectorySaved {
  type: 'directorySaved';
  directory: Directory;
}

export interface DirectoryRejected {
  type: 'directoryRejected';
  path: string;
  reason: string;
}

export interface DirectorySuggestions {
  type: 'directorySuggestions';
  paths: string[];
}

export interface TerminalAvailability {
  type: 'terminalAvailability';
  available: boolean;
  reason?: string;
}

export interface TerminalSessionOpened {
  type: 'terminalSessionOpened';
  agentId: number;
}

export interface TerminalSessionClosed {
  type: 'terminalSessionClosed';
  agentId: number;
  exitCode?: number;
}

export interface AgentDiagnostics {
  type: 'agentDiagnostics';
  agents: Record<string, any>[];
}

export interface WebviewReady {
  type: 'webviewReady';
}

export interface LaunchAgent {
  type: 'launchAgent';
  directoryPath?: string;
}

export interface FocusAgent {
  type: 'focusAgent';
  id: number;
}

export interface CloseAgent {
  type: 'closeAgent';
  id: number;
}

export interface SaveAgentSeats {
  type: 'saveAgentSeats';
  seats: Record<string, SeatAssignment>;
}

export interface SeatAssignment {
  palette: number;
  hueShift: number;
  seatId: string | null;
}

export interface SaveLayout {
  type: 'saveLayout';
  layout: Record<string, any>;
}

export interface SetSoundEnabled {
  type: 'setSoundEnabled';
  enabled: boolean;
}

export interface SetLastSeenVersion {
  type: 'setLastSeenVersion';
  version: string;
}

export interface SetAlwaysShowLabels {
  type: 'setAlwaysShowLabels';
  enabled: boolean;
}

export interface SetGhostHeadlessAgents {
  type: 'setGhostHeadlessAgents';
  enabled: boolean;
}

export interface SetHooksEnabled {
  type: 'setHooksEnabled';
  providerId: string;
  enabled: boolean;
}

export interface HooksConsentResponse {
  type: 'hooksConsentResponse';
  providerId: string;
  choice: HooksConsentChoice;
}

export type HooksConsentChoice = 'install' | 'notNow' | 'never';

export interface SetHooksInfoShown {
  type: 'setHooksInfoShown';
}

export interface SetWatchAllSessions {
  type: 'setWatchAllSessions';
  enabled: boolean;
}

export interface ExportLayout {
  type: 'exportLayout';
}

export interface ImportLayout {
  type: 'importLayout';
}

export interface OpenSessionsFolder {
  type: 'openSessionsFolder';
}

export interface AddExternalAssetDirectory {
  type: 'addExternalAssetDirectory';
  path?: string;
}

export interface RemoveExternalAssetDirectory {
  type: 'removeExternalAssetDirectory';
  path: string;
}

export interface SaveAreaMappings {
  type: 'saveAreaMappings';
  mappings: Record<string, string[]>;
}

export interface SetShowAreas {
  type: 'setShowAreas';
  enabled: boolean;
}

export interface SetShowHoneypotStatus {
  type: 'setShowHoneypotStatus';
  enabled: boolean;
}

export interface SetBypassPermissions {
  type: 'setBypassPermissions';
  enabled: boolean;
}

export interface SetAutoReview {
  type: 'setAutoReview';
  enabled: boolean;
}

export interface SetShowHostDirectories {
  type: 'setShowHostDirectories';
  enabled: boolean;
}

export interface SaveDirectory {
  type: 'saveDirectory';
  name: string;
  path: string;
  previousPath?: string;
}

export interface RemoveDirectory {
  type: 'removeDirectory';
  path: string;
}

export interface RequestDirectorySuggestions {
  type: 'requestDirectorySuggestions';
}

export interface RequestDiagnostics {
  type: 'requestDiagnostics';
}

export interface TickIssueDecisionOption {
  type: 'tickIssueDecisionOption';
  cardId: string;
  questionIndex: number;
  optionIndex: number;
}

export interface GenerateDecisionOptions {
  type: 'generateDecisionOptions';
  cardId: string;
}

export interface ChooseDecisionOption {
  type: 'chooseDecisionOption';
  cardId: string;
  optionIndex: number;
}
