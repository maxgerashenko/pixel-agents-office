import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { renameAreaInMappings } from '../../core/src/areaRenames.js';
import { toMajorMinor } from './changelogData.js';
import { AgentCardBar } from './components/AgentCardBar.js';
import { AttackLogModal } from './components/AttackLogModal.js';
import { AutoReviewBlimp } from './components/AutoReviewBlimp.js';
import { BottomToolbar } from './components/BottomToolbar.js';
import { ChangelogModal } from './components/ChangelogModal.js';
import { ConnectionIndicator } from './components/ConnectionIndicator.js';
import { DebugView } from './components/DebugView.js';
import { DirectoryModal } from './components/DirectoryModal.js';
import { EditActionBar } from './components/EditActionBar.js';
import { HoneypotLabel } from './components/HoneypotLabel.js';
import { IntroBubble } from './components/IntroBubble.js';
import { MergeCelebration } from './components/MergeCelebration.js';
import { MigrationNotice } from './components/MigrationNotice.js';
import { MusicButton } from './components/MusicButton.js';
import {
  agentsNeedingPermission,
  needsYouEntries as needsYouLogEntries,
  permissionRequests,
} from './components/needsYou.js';
import { NeedsYouEdge } from './components/NeedsYouEdge.js';
import { NeedsYouLog } from './components/NeedsYouLog.js';
import { NeedsYouModal } from './components/NeedsYouModal.js';
import { RulesModal } from './components/RulesModal.js';
import { SettingsModal } from './components/SettingsModal.js';
import { SkyFastForwardButton } from './components/SkyFastForwardButton.js';
import { TerminalDrawer } from './components/TerminalDrawer.js';
import { TestRunsModal } from './components/TestRunsModal.js';
import { Tooltip } from './components/Tooltip.js';
import { Button } from './components/ui/Button.js';
import { Modal } from './components/ui/Modal.js';
import { UsageDashboardModal } from './components/UsageDashboardModal.js';
import { UsageMeter } from './components/UsageMeter.js';
import { VersionIndicator } from './components/VersionIndicator.js';
import { ViewZoomMenu } from './components/ViewZoomMenu.js';
import { WhiteboardModal } from './components/WhiteboardModal.js';
import { ZoomControls } from './components/ZoomControls.js';
import {
  FIT_OBSTACLE_ATTR,
  OFFICE_CANVAS_TEST_ID,
  READ_ONLY_CONTROL_HINT,
  SKY_BUTTON_ZOOM_INSET,
  VIEW_BOTTOM_MARGIN_CSS_PX,
  VIEW_FIT_CHECK_MS,
  VIEW_OPEN_TOP_FRACTION,
  VIEW_ZOOM_MAX_EXTRA_STEPS,
  VIEW_ZOOM_MAX_LESS_STEPS,
  VIEW_ZOOM_OPEN_TOP_FRACTION,
  VIEW_ZOOM_STORAGE_KEY,
} from './constants.js';
import { useDirectoryEditor } from './hooks/useDirectoryEditor.js';
import { useEditorActions } from './hooks/useEditorActions.js';
import { useEditorKeyboard } from './hooks/useEditorKeyboard.js';
import type { Directory } from './hooks/useExtensionMessages.js';
import { useExtensionMessages } from './hooks/useExtensionMessages.js';
import { useIntroTour } from './hooks/useIntroTour.js';
import { useIsMobile } from './hooks/useIsMobile.js';
import { useKeyboardViewport } from './hooks/useKeyboardViewport.js';
import { useTerminalDrawer } from './hooks/useTerminalDrawer.js';
import { MobileShell } from './mobile/MobileShell.js';
import { useMobileShell } from './mobile/useMobileShell.js';
import { OfficeCanvas } from './office/components/OfficeCanvas.js';
import { ToolOverlay } from './office/components/ToolOverlay.js';
import { EditorState } from './office/editor/editorState.js';
import { EditorToolbar } from './office/editor/EditorToolbar.js';
import { cloudUrlOf } from './office/engine/cloudAgents.js';
import { OfficeState } from './office/engine/officeState.js';
import { exportLayoutToFile } from './office/layout/exportLayout.js';
import { isRotatable } from './office/layout/furnitureCatalog.js';
import { migrateLayoutColors } from './office/layout/layoutSerializer.js';
import type { CanvasRect } from './office/projection.js';
import { overlayProjection } from './office/projection.js';
import { getPetCount } from './office/sprites/petSpriteData.js';
import { EditTool, type OfficeLayout, TILE_SIZE } from './office/types.js';
import { isBrowserRuntime, isE2E } from './runtime.js';
import { installTestHooks } from './testHooks.js';
import { transport } from './transport/index.js';

// Game state lives outside React — updated imperatively by message handlers
const officeStateRef = { current: null as OfficeState | null };
const editorState = new EditorState();

// Test-only observability hooks (message/sound logs, addAgent wrapper, selectAgent).
// Installed only under the e2e harness so they never patch prototypes or grow
// unbounded logs in a real user's session.
if (isE2E) installTestHooks(officeStateRef);

function getOfficeState(): OfficeState {
  if (!officeStateRef.current) {
    officeStateRef.current = new OfficeState();
  }
  return officeStateRef.current;
}

function App() {
  // Browser runtime (dev or static dist): dispatch mock messages after the
  // useExtensionMessages listener has been registered.
  useEffect(() => {
    // browserMock is for Vite dev mode only (UI prototyping without a server).
    // In standalone server mode, the server sends all state over WebSocket.
    // In VS Code mode, the extension sends all state via postMessage.
    if (isBrowserRuntime && import.meta.env.DEV) {
      void import('./browserMock.js').then(({ dispatchMockMessages }) => dispatchMockMessages());
    }
  }, []);

  // useEditorActions runs before useExtensionMessages owns areaMappings, so the
  // rename callback goes through a ref that is filled once those exist.
  const areasRenamedRef = useRef<(renames: Array<[string, string]>) => void>(() => {});
  const handleAreasRenamed = useCallback(
    (renames: Array<[string, string]>) => areasRenamedRef.current(renames),
    [],
  );
  const editor = useEditorActions(getOfficeState, editorState, {
    onAreasRenamed: handleAreasRenamed,
  });

  const isEditDirty = useCallback(
    () => editor.isEditMode && editor.isDirty,
    [editor.isEditMode, editor.isDirty],
  );

  const {
    agents,
    selectedAgent,
    agentTools,
    agentStatuses,
    agentAwaitingInput,
    agentSeenActivity,
    subagentTools,
    subagentCharacters,
    layoutReady,
    layoutWasReset,
    loadedAssets,
    directories,
    directoryRejection,
    directorySaved,
    directorySuggestions,
    agentDirectoryNames,
    externalAssetDirectories,
    lastSeenVersion,
    extensionVersion,
    watchAllSessions,
    setWatchAllSessions,
    alwaysShowLabels,
    ghostHeadlessAgents,
    setGhostHeadlessAgents,
    hooksEnabled,
    hooksInstalled,
    hooksStatusSeq,
    hooksInfoShown,
    consentRequest,
    dismissConsentRequest,
    areaMappings,
    setAreaMappings,
    showAreas,
    setShowAreas,
    showHoneypotStatus,
    setShowHoneypotStatus,
    bypassPermissions,
    setBypassPermissions,
    showHostDirectories,
    setShowHostDirectories,
    officeReadOnly,
    terminalAvailable,
    terminalUnavailableReason,
    terminalAgentIds,
    usage,
  } = useExtensionMessages(getOfficeState, editor.setLastSavedLayout, isEditDirty);

  // Show migration notice once layout reset is detected
  const [migrationNoticeDismissed, setMigrationNoticeDismissed] = useState(false);
  const showMigrationNotice = layoutWasReset && !migrationNoticeDismissed;

  const [isChangelogOpen, setIsChangelogOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHooksInfoOpen, setIsHooksInfoOpen] = useState(false);
  const [isWhiteboardOpen, setIsWhiteboardOpen] = useState(false);
  const [isLimitsOpen, setIsLimitsOpen] = useState(false);
  const [isAttackLogOpen, setIsAttackLogOpen] = useState(false);
  // Needs-you popup: null = closed, 'all' = every waiting agent, number = that agent.
  const [needsYouView, setNeedsYouView] = useState<'all' | number | null>(null);
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const [isTestRunsOpen, setIsTestRunsOpen] = useState(false);
  const [whiteboardView, setWhiteboardView] = useState<'board' | 'blocked'>('board');
  const [hooksTooltipDismissed, setHooksTooltipDismissed] = useState(false);
  const [isDebugMode, setIsDebugMode] = useState(false);
  const [alwaysShowOverlay, setAlwaysShowOverlay] = useState(false);

  // Mobile shell (phones, touch tablets): office and terminal as sliding
  // full-screen pages with the cards in a bottom bar. Desktop keeps the
  // right-docked drawer.
  const isMobile = useIsMobile();
  // Software keyboard: whether it is up (the key bar shows), and the height
  // to clamp the shell to so the terminal shrinks (and the PTY resizes)
  // instead of hiding its input line under the keys (iOS only — Android
  // resizes the layout viewport itself).
  const keyboard = useKeyboardViewport(isMobile);
  // The office's imperative character selection, mirrored into React so the
  // card bars can restyle the focused agent's card on canvas taps.
  const focusedAgentId = useSyncExternalStore(
    useCallback((onChange: () => void) => getOfficeState().subscribeSelection(onChange), []),
    () => getOfficeState().selectedAgentId,
  );

  // Standalone only: every input here stays false/empty under VS Code. Owns the
  // active tab on both shells; the desktop-only bits (isOpen, width, resize)
  // are simply unread on mobile, where the sliding track plays the drawer.
  const terminalDrawer = useTerminalDrawer({
    terminalAgentIds,
    getOfficeState,
    agentTools,
    agentStatuses,
    agentAwaitingInput,
    agentSeenActivity,
  });

  const launchIntoDirectory = useCallback((directory: Directory) => {
    transport.send({ type: 'launchAgent', directoryPath: directory.path });
  }, []);
  const mobileShell = useMobileShell({
    getOfficeState,
    terminalAgentIds,
    drawer: terminalDrawer,
    focusedAgentId,
    launchAgent: launchIntoDirectory,
  });

  const currentMajorMinor = toMajorMinor(extensionVersion);

  const handleWhatsNewDismiss = useCallback(() => {
    transport.send({ type: 'setLastSeenVersion', version: currentMajorMinor });
  }, [currentMajorMinor]);

  const handleOpenChangelog = useCallback(() => {
    setIsChangelogOpen(true);
    transport.send({ type: 'setLastSeenVersion', version: currentMajorMinor });
  }, [currentMajorMinor]);

  // Sync alwaysShowOverlay from persisted settings
  useEffect(() => {
    setAlwaysShowOverlay(alwaysShowLabels);
  }, [alwaysShowLabels]);

  const directoryEditor = useDirectoryEditor({
    directories,
    directoryRejection,
    directorySaved,
    areaMappings,
    setAreaMappings,
    getOfficeState,
  });

  const handleToggleDebugMode = useCallback(() => setIsDebugMode((prev) => !prev), []);
  const handleToggleAlwaysShowOverlay = useCallback(() => {
    setAlwaysShowOverlay((prev) => {
      const newVal = !prev;
      transport.send({ type: 'setAlwaysShowLabels', enabled: newVal });
      return newVal;
    });
  }, []);

  // Toggle "Display headless as ghosts". setGhostHeadlessAgents also updates the
  // renderer's module copy, so the office redraws on the next frame.
  const handleToggleGhostHeadlessAgents = useCallback(() => {
    const next = !ghostHeadlessAgents;
    setGhostHeadlessAgents(next);
    transport.send({ type: 'setGhostHeadlessAgents', enabled: next });
  }, [ghostHeadlessAgents, setGhostHeadlessAgents]);

  const handleSelectAgent = useCallback((id: number) => {
    transport.send({ type: 'focusAgent', id });
  }, []);

  // The Intro's wire-facing state machine — which asks survive being mooted,
  // when a hooksStatus is this tour's install verdict — lives in useIntroTour
  // (pure reducer in introTourState.ts); the App only wires it to the bubble.
  const {
    intro,
    installFailed,
    installPending,
    onChoice: handleConsentChoice,
    onClose: handleIntroClose,
  } = useIntroTour({ consentRequest, hooksInstalled, hooksStatusSeq, dismissConsentRequest });

  // The Settings surface renders one provider today; its checkbox binds to
  // the Claude row of the per-provider install-state map.
  const claudeHooksInstalled = hooksInstalled['claude'] === true;

  // Mutate Directory→Area mappings locally + send to server. Updates OfficeState in
  // the same tick so a follow-up agentCreated picks up the new mapping.
  const handleAreaMappingChange = useCallback(
    (directoryName: string, areaLabel: string, action: 'add' | 'remove') => {
      const current = areaMappings[directoryName] ?? [];
      let nextLabels: string[];
      if (action === 'add') {
        if (current.includes(areaLabel)) return;
        nextLabels = [...current, areaLabel];
      } else {
        nextLabels = current.filter((l) => l !== areaLabel);
      }
      const next = { ...areaMappings };
      if (nextLabels.length === 0) {
        delete next[directoryName];
      } else {
        next[directoryName] = nextLabels;
      }
      setAreaMappings(next);
      getOfficeState().setAreaMappings(next);
      transport.send({ type: 'saveAreaMappings', mappings: next });
    },
    [areaMappings, setAreaMappings],
  );

  // An area was renamed (edit, undo, redo, reset): carry its Directory mappings
  // to the new label. Runs BEFORE the layout rebuild.
  areasRenamedRef.current = (renames) => {
    const os = getOfficeState();
    const next = renameAreaInMappings(os.areaMappings, renames);
    if (next === os.areaMappings) return;
    // Assigned directly, not via os.setAreaMappings: the layout rebuild that
    // follows re-seats agents once against a consistent label + mapping.
    // setAreaMappings re-checks seats while the layout still carries the old
    // label, which would briefly evict agents from their area.
    os.areaMappings = next;
    setAreaMappings(next);
    // Not persisted from here: the host rewrites the stored mappings together
    // with the layout save that carries the rename (both are one write there).
  };

  // Toggle global Show Areas — persisted via setShowAreas message; runs server-
  // side through configPersistence.
  // Show honeypot status: hidden by default, persisted via setShowHoneypotStatus.
  const onToggleShowHoneypotStatus = useCallback(() => {
    const next = !showHoneypotStatus;
    setShowHoneypotStatus(next);
    transport.send({ type: 'setShowHoneypotStatus', enabled: next });
  }, [showHoneypotStatus, setShowHoneypotStatus]);

  const onToggleShowAreas = useCallback(() => {
    const next = !showAreas;
    setShowAreas(next);
    transport.send({ type: 'setShowAreas', enabled: next });
  }, [showAreas, setShowAreas]);

  // When AREA_PAINT is active in the editor, force the overlay on even if the
  // user has toggled Show Areas off globally — they need to see what they're
  // editing. The selected area's overlay is alpha-bumped via activeAreaLabel.
  const isEditingAreas = editor.isEditMode && editorState.activeTool === EditTool.AREA_PAINT;
  const effectiveShowAreas = isEditingAreas || showAreas;
  const activeAreaLabel = isEditingAreas ? editor.selectedAreaLabel : null;

  // e2e: register the component-scoped editor-action drivers + the effective
  // show-areas gate on the test-hooks namespace (module-load installTestHooks
  // can't reach these React callbacks). The action drivers bypass canvas
  // pixel→tile geometry — the handlers still own undo/dirty/rebuild; for specs
  // that drive the real canvas gesture instead, getTileCenter projects a tile
  // to canvas CSS pixels with the renderer's own zoom + pan. Guarded on isE2E.
  useEffect(() => {
    if (!isE2E || typeof window === 'undefined') return;
    const hooks = (window.__pixelAgentsTestHooks ??= {});
    hooks.editorTileAction = (col, row) => editor.handleEditorTileAction(col, row);
    hooks.editorEraseAction = (col, row) => editor.handleEditorEraseAction(col, row);
    hooks.editorDrop = (uid, col, row, duplicate = false) =>
      editor.handleDrop(uid, col, row, { duplicate });
    hooks.getTileCenter = (col, row) => {
      const canvas = document.querySelector(`[data-testid="${OFFICE_CANVAS_TEST_ID}"]`);
      if (!canvas) return null;
      const projection = overlayProjection(
        getOfficeState().getLayout(),
        canvas.getBoundingClientRect(),
        editor.zoom,
        editor.panRef.current,
        window.devicePixelRatio || 1,
      );
      return {
        x: projection.toScreenX((col + 0.5) * TILE_SIZE),
        y: projection.toScreenY((row + 0.5) * TILE_SIZE),
      };
    };
    hooks.getShowAreas = () => effectiveShowAreas;
  }, [
    editor.handleEditorTileAction,
    editor.handleEditorEraseAction,
    editor.handleDrop,
    editor.zoom,
    editor.panRef,
    effectiveShowAreas,
  ]);

  const containerRef = useRef<HTMLDivElement>(null);

  const [editorTickForKeyboard, setEditorTickForKeyboard] = useState(0);
  useEditorKeyboard(
    editor.isEditMode,
    editorState,
    editor.handleDeleteSelected,
    editor.handleRotateSelected,
    editor.handleToggleState,
    editor.handleUndo,
    editor.handleRedo,
    useCallback(() => setEditorTickForKeyboard((n) => n + 1), []),
    editor.handleToggleEditMode,
  );

  const handleCloseAgent = useCallback((id: number) => {
    transport.send({ type: 'closeAgent', id });
  }, []);

  const { reveal: revealTerminal } = terminalDrawer;
  const { showTerminal: showMobileTerminal } = mobileShell;
  // Fit-to-width reads the canvas's backing-store width (device pixels — the
  // unit zoom is measured in) at click time, so a docked terminal drawer or a
  // resized window is already accounted for. The office takes the largest
  // zoom at which no panel covers it: it stays below every `top` obstacle and
  // clear of every `bottom` one (the toolbar and zoom buttons float over the
  // canvas). Notifications are not obstacles — they may cover the office.
  // What the panels around the canvas leave free, in canvas device pixels.
  const measureFitSpace = useCallback(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(
      `[data-testid="${OFFICE_CANVAS_TEST_ID}"]`,
    );
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    let top = 0;
    let bottom = 0;
    const obstacles: CanvasRect[] = [];
    document.querySelectorAll(`[${FIT_OBSTACLE_ATTR}]`).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (el.getAttribute(FIT_OBSTACLE_ATTR) === 'top') {
        top = Math.max(top, (r.bottom - rect.top) * dpr);
      } else {
        bottom = Math.max(bottom, (rect.bottom - r.top) * dpr);
        obstacles.push({
          x: (r.left - rect.left) * dpr,
          y: (r.top - rect.top) * dpr,
          w: r.width * dpr,
          h: r.height * dpr,
        });
      }
    });
    return { canvas: { width: canvas.width, height: canvas.height }, top, bottom, obstacles };
  }, []);

  // Edit mode's fit button (and auto-fit): the largest zoom whose width fits;
  // floating panels may still cover the office there.
  const handleFitWidth = useCallback(() => {
    const m = measureFitSpace();
    if (!m) return;
    editor.handleFitWidth(m.canvas, { top: m.top, obstacles: m.obstacles });
  }, [editor, measureFitSpace]);

  // View mode: the camera is locked to the whole office, fitted to the band
  // between the top and bottom panels — nothing to zoom or pan, and no panel
  // covers it. Refits when the window, a panel (usage strip, cards, terminal
  // drawer, toolbar) or the layout changes, and on leaving edit mode. Editing
  // frees the camera and panels may overlap the office again.
  const viewLocked = !editor.isEditMode;
  const handleFitContainRef = useRef(editor.handleFitContain);
  handleFitContainRef.current = editor.handleFitContain;
  // The size menu's level: whole zoom steps above the fitted size. Only the
  // fit decides how many exist (`viewMaxSteps`), so the chosen step is clamped.
  const [viewStep, setViewStep] = useState(() => {
    try {
      const n = Number(localStorage.getItem(VIEW_ZOOM_STORAGE_KEY));
      return Number.isInteger(n) ? n : 0;
    } catch {
      return 0;
    }
  });
  const [viewMaxSteps, setViewMaxSteps] = useState(0);
  const [viewMinSteps, setViewMinSteps] = useState(0);
  const viewStepRef = useRef(viewStep);
  viewStepRef.current = viewStep;
  const changeViewStep = useCallback((step: number) => {
    setViewStep(step);
    try {
      localStorage.setItem(VIEW_ZOOM_STORAGE_KEY, String(step));
    } catch {
      /* storage unavailable: the level just isn't remembered */
    }
  }, []);
  useEffect(() => {
    if (!viewLocked || !layoutReady) return;
    let lastSignature = '';
    let lastLayout: unknown = null;
    const refit = () => {
      const m = measureFitSpace();
      if (!m || m.canvas.width === 0 || m.canvas.height === 0) return;
      const layout = getOfficeState().getLayout();
      const signature = `${m.canvas.width}x${m.canvas.height}|${m.top}|${m.bottom}|${viewStepRef.current}`;
      if (signature === lastSignature && layout === lastLayout) return;
      lastSignature = signature;
      lastLayout = layout;
      const view = handleFitContainRef.current(m.canvas, {
        top: m.top,
        bottom: m.bottom,
        bottomMargin: VIEW_BOTTOM_MARGIN_CSS_PX * (window.devicePixelRatio || 1),
        minOpenTop: VIEW_OPEN_TOP_FRACTION * m.canvas.height,
        extraSteps: viewStepRef.current,
        maxExtraSteps: VIEW_ZOOM_MAX_EXTRA_STEPS,
        maxLessSteps: VIEW_ZOOM_MAX_LESS_STEPS,
        extraMinOpenTop: VIEW_ZOOM_OPEN_TOP_FRACTION * m.canvas.height,
      });
      setViewMaxSteps(view.maxSteps);
      setViewMinSteps(view.minSteps);
      if (view.steps !== viewStepRef.current) setViewStep(view.steps);
    };
    const frame = requestAnimationFrame(refit);
    const interval = setInterval(refit, VIEW_FIT_CHECK_MS);
    window.addEventListener('resize', refit);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(interval);
      window.removeEventListener('resize', refit);
    };
  }, [viewLocked, layoutReady, measureFitSpace, viewStep]);

  // Frame the office the way the fit button does: once when the layout first
  // arrives, then again whenever the cards/agents change or the window resizes
  // (they move the toolbars, which are the fit's obstacles) — until the user
  // takes the camera by zooming or panning. "Untouched" means zoom and pan
  // still equal what the last automatic fit left. Deferred a frame so the
  // canvas has its backing-store size and the toolbars are laid out. Skipped
  // if the intro greeter already holds the camera, which fitting would cancel.
  // The latest callback rides in a ref so re-renders (a new `editor` object
  // each time) don't cancel the pending frame.
  const viewLockedRef = useRef(viewLocked);
  viewLockedRef.current = viewLocked;
  const handleFitWidthRef = useRef(handleFitWidth);
  handleFitWidthRef.current = handleFitWidth;
  const zoomRef = useRef(editor.zoom);
  zoomRef.current = editor.zoom;
  const autoFitRef = useRef<{ zoom: number; x: number; y: number } | null>(null);
  const autoFit = useCallback(() => {
    if (viewLockedRef.current || getOfficeState().greeterCameraTarget) return;
    const last = autoFitRef.current;
    const pan = editor.panRef.current;
    if (last && (zoomRef.current !== last.zoom || pan.x !== last.x || pan.y !== last.y)) return;
    handleFitWidthRef.current();
    // zoom lands on the next render; record the fit once it has.
    requestAnimationFrame(() => {
      const p = editor.panRef.current;
      autoFitRef.current = { zoom: zoomRef.current, x: p.x, y: p.y };
    });
  }, [editor.panRef]);
  const autoFitDeps = layoutReady ? agents.length : -1;
  useEffect(() => {
    if (autoFitDeps < 0) return;
    const frame = requestAnimationFrame(autoFit);
    return () => cancelAnimationFrame(frame);
  }, [autoFitDeps, autoFit]);
  useEffect(() => {
    if (!layoutReady) return;
    let frame = 0;
    const onResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(autoFit);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(frame);
    };
  }, [layoutReady, autoFit]);

  const handleClick = useCallback(
    (agentId: number) => {
      // If clicked agent is a sub-agent, focus the parent's terminal instead
      const os = getOfficeState();
      // A cloud session has no terminal here: its click opens its page on claude.ai
      const cloudUrl = cloudUrlOf(os, agentId);
      if (cloudUrl !== null) {
        if (cloudUrl.startsWith('https://claude.ai/')) {
          window.open(cloudUrl, '_blank', 'noopener,noreferrer');
        }
        return;
      }
      const focusId = os.terminalOwnerOf(agentId);
      transport.send({ type: 'focusAgent', id: focusId });
      // Standalone: focusAgent is a no-op server-side (there's no editor to
      // raise a panel in), so focus is resolved here — reveal the agent's tab
      // (desktop drawer) and slide to the terminal page (mobile). A Teammate
      // without a terminal of its own runs in its Lead's, so it reveals that
      // one (VS Code resolves the same way server-side).
      const leadId = os.characters.get(focusId)?.leadAgentId;
      const terminalId =
        leadId !== undefined && !terminalAgentIds.includes(focusId) ? leadId : focusId;
      if (terminalAgentIds.includes(terminalId)) {
        revealTerminal(terminalId);
        if (isMobile) showMobileTerminal();
      }
    },
    [terminalAgentIds, isMobile, revealTerminal, showMobileTerminal],
  );

  // Card click when there is no terminal pane to switch (VS Code, or a
  // watch-only standalone session): ask the host to raise the agent's own
  // terminal — VS Code shows the editor terminal, standalone has nothing to
  // show — and select its character so the office follows the click.
  const handleCardSelect = useCallback((agentId: number) => {
    transport.send({ type: 'focusAgent', id: agentId });
    getOfficeState().selectAndFollow(agentId);
  }, []);

  const officeState = getOfficeState();

  // Merged set of Directories the Areas dropdown can map: host-contributed ones plus
  // every distinct Directory an agent has run in this session (deduped by name; name
  // is the areaMappings key / seat-bias identity, path is only the React list key).
  const needsYouIds = useMemo(() => agentsNeedingPermission(agentTools), [agentTools]);
  const needsYouEntries = useMemo(
    () =>
      Object.entries(permissionRequests(agentTools)).map(([id, requests]) => ({
        agentId: Number(id),
        name: terminalDrawer.getName(Number(id)),
        requests,
      })),
    [agentTools, terminalDrawer],
  );

  const areaDirectories = useMemo(() => {
    const byName = new Map<string, { name: string; path: string }>();
    for (const f of directories) byName.set(f.name, f);
    for (const name of agentDirectoryNames) {
      if (!byName.has(name)) byName.set(name, { name, path: name });
    }
    return [...byName.values()];
  }, [directories, agentDirectoryNames]);

  // The Areas the office defines, offered as a multi-select in the Directory
  // modal. Read straight off the layout (imperative state) on each render, so a
  // layout that loaded — or an Area just added in the editor — is in the list
  // the next time the modal opens.
  const areaLabels = (officeState.getLayout().areas ?? []).map((area) => area.label);

  // Areas authoring is available when the layout already defines areas, or when
  // there is at least one mappable Directory. Decouples the Areas UI from VS Code
  // multi-root workspaces (fixes single-root VS Code AND standalone, where
  // directories is always empty).
  const areasAvailable =
    (officeState.getLayout().areas?.length ?? 0) > 0 || areaDirectories.length > 0;

  const handleExportLayout = useCallback(() => {
    exportLayoutToFile(getOfficeState().getLayout());
  }, []);

  const handleImportLayout = useCallback(
    (file: File) => {
      // Browser-native import (standalone): read + validate + apply directly,
      // bypassing the layoutLoaded message whose dirty guard would skip it.
      if (
        isEditDirty() &&
        !window.confirm('Replace the current layout? Unsaved edits will be lost.')
      ) {
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const imported = JSON.parse(String(reader.result)) as Record<string, unknown>;
          // Match the VS Code guard, plus the furniture-array check VS Code omits
          // (migrate + rebuild iterate furniture and would throw on a non-array).
          if (
            imported.version !== 1 ||
            !Array.isArray(imported.tiles) ||
            !Array.isArray(imported.furniture)
          ) {
            window.alert('Invalid layout file.');
            return;
          }
          const migrated = migrateLayoutColors(imported as unknown as OfficeLayout);
          getOfficeState().rebuildFromLayout(migrated);
          editor.setLastSavedLayout(migrated);
          transport.send({
            type: 'saveLayout',
            layout: migrated as unknown as Record<string, unknown>,
          });
          editor.markClean();
        } catch {
          window.alert('Failed to read or parse layout file.');
        }
      };
      reader.readAsText(file);
    },
    [isEditDirty, editor],
  );

  // Force dependency on editorTickForKeyboard to propagate keyboard-triggered re-renders
  void editorTickForKeyboard;

  // Show "Press R to rotate" hint when a rotatable item is selected or being placed
  const showRotateHint =
    editor.isEditMode &&
    (() => {
      if (editorState.selectedFurnitureUid) {
        const item = officeState
          .getLayout()
          .furniture.find((f) => f.uid === editorState.selectedFurnitureUid);
        if (item && isRotatable(item.type)) return true;
      }
      if (
        editorState.activeTool === EditTool.FURNITURE_PLACE &&
        isRotatable(editorState.placingType)
      ) {
        return true;
      }
      return false;
    })();

  if (!layoutReady) {
    return <div className="w-full h-full flex items-center justify-center ">Loading...</div>;
  }

  // The office region is shared by both shells: desktop mounts it as the
  // flexing left half of the split view (the terminal panel docks beside it);
  // mobile mounts it as the first page of the sliding track. containerRef
  // (ToolOverlay geometry) rides along either way.
  const officeRegion = (
    <div
      ref={containerRef}
      className={`relative h-full overflow-hidden ${isMobile ? 'w-full' : 'flex-1 min-w-0'}`}
    >
      <OfficeCanvas
        officeState={officeState}
        onClick={handleClick}
        isEditMode={editor.isEditMode}
        cameraLocked={viewLocked}
        editorState={editorState}
        onEditorTileAction={editor.handleEditorTileAction}
        onEditorEraseAction={editor.handleEditorEraseAction}
        onEditorSelectionChange={editor.handleEditorSelectionChange}
        onDeleteSelected={editor.handleDeleteSelected}
        onRotateSelected={editor.handleRotateSelected}
        onDrop={editor.handleDrop}
        editorTick={editor.editorTick}
        zoom={editor.zoom}
        onZoomChange={editor.handleZoomChange}
        panRef={editor.panRef}
        showAreas={effectiveShowAreas}
        activeAreaLabel={activeAreaLabel}
        tapSelectsFirst={isMobile}
        onLimitsTap={() => setIsLimitsOpen(true)}
        onWhiteboardTap={(view) => {
          setWhiteboardView(view ?? 'board');
          setIsWhiteboardOpen(true);
        }}
        onVillageTap={() => setIsAttackLogOpen(true)}
        onDataCenterTap={() => setIsRulesOpen(true)}
        onTestsTap={() => setIsTestRunsOpen(true)}
      />

      {!isDebugMode ? (
        <>
          {/* Mobile: pinch replaces the zoom buttons, and the toolbar's
                jobs move to the card bar (+) and the floating Settings button. */}
          {!isMobile && editor.isEditMode && (
            <ZoomControls
              zoom={editor.zoom}
              onZoomChange={editor.handleZoomChange}
              onFitWidth={handleFitWidth}
            />
          )}

          {/* Vignette overlay */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ background: 'var(--vignette)' }}
          />

          {editor.isEditMode && editor.isDirty && (
            <EditActionBar editor={editor} editorState={editorState} />
          )}

          {showRotateHint && (
            <div
              className="absolute left-1/2 -translate-x-1/2 z-11 bg-accent-bright text-white text-sm py-3 px-8 rounded-none border-2 border-accent shadow-pixel pointer-events-none whitespace-nowrap"
              style={{ top: editor.isDirty ? 64 : 8 }}
            >
              Rotate (R)
            </div>
          )}

          {editor.isEditMode &&
            (() => {
              const selUid = editorState.selectedFurnitureUid;
              const selColor = selUid
                ? (officeState.getLayout().furniture.find((f) => f.uid === selUid)?.color ?? null)
                : null;
              return (
                <EditorToolbar
                  activeTool={editorState.activeTool}
                  selectedTileType={editorState.selectedTileType}
                  selectedFurnitureType={editorState.placingType}
                  selectedFurnitureUid={selUid}
                  selectedFurnitureColor={selColor}
                  floorColor={editorState.floorColor}
                  wallColor={editorState.wallColor}
                  selectedWallSet={editorState.selectedWallSet}
                  onToolChange={editor.handleToolChange}
                  onTileTypeChange={editor.handleTileTypeChange}
                  onFloorColorChange={editor.handleFloorColorChange}
                  onWallColorChange={editor.handleWallColorChange}
                  onWallSetChange={editor.handleWallSetChange}
                  onSelectedFurnitureColorChange={editor.handleSelectedFurnitureColorChange}
                  pickedFurnitureColor={editorState.pickedFurnitureColor}
                  onPickedFurnitureColorChange={editor.handlePickedFurnitureColorChange}
                  onColorPickToggle={editor.handleColorPickToggle}
                  onFurnitureTypeChange={editor.handleFurnitureTypeChange}
                  loadedAssets={loadedAssets}
                  activePetTypes={officeState.getActivePetTypes()}
                  petCount={getPetCount()}
                  onPetToggle={editor.handlePetToggle}
                  carpetVariant={editor.carpetVariant}
                  carpetColor={editor.carpetColor}
                  carpetAccentColor={editor.carpetAccentColor}
                  onCarpetVariantChange={editor.handleCarpetVariantChange}
                  onCarpetColorChange={editor.handleCarpetColorChange}
                  onCarpetAccentColorChange={editor.handleCarpetAccentColorChange}
                  areas={officeState.getLayout().areas ?? []}
                  selectedAreaLabel={editor.selectedAreaLabel}
                  directories={areaDirectories}
                  areasAvailable={areasAvailable}
                  areaMappings={areaMappings}
                  onSelectArea={editor.handleSelectArea}
                  onAddArea={editor.handleAddArea}
                  onRemoveArea={editor.handleRemoveArea}
                  onRenameArea={editor.handleRenameArea}
                  onAreaColorChange={editor.handleAreaColorChange}
                  onAreaMappingChange={handleAreaMappingChange}
                />
              );
            })()}

          <ToolOverlay
            officeState={officeState}
            agents={agents}
            agentTools={agentTools}
            subagentTools={subagentTools}
            subagentCharacters={subagentCharacters}
            containerRef={containerRef}
            zoom={editor.zoom}
            panRef={editor.panRef}
            onCloseAgent={handleCloseAgent}
            alwaysShowOverlay={alwaysShowOverlay}
          />
        </>
      ) : (
        <DebugView
          agents={agents}
          selectedAgent={selectedAgent}
          agentTools={agentTools}
          agentStatuses={agentStatuses}
          subagentTools={subagentTools}
          officeState={officeState}
          onSelectAgent={handleSelectAgent}
        />
      )}

      {/* Hooks first-run tooltip. Gated on hooksInstalled (the hooksStatus
          message), NOT the hooksEnabled preference: hooksEnabled defaults true
          while first-run consent is still pending, and announcing "Instant
          Detection Active" before anything is installed would be a lie. */}
      {hooksEnabled && claudeHooksInstalled && !hooksInfoShown && !hooksTooltipDismissed && (
        <Tooltip
          title="Instant Detection Active"
          position="top-right"
          onDismiss={() => {
            setHooksTooltipDismissed(true);
            transport.send({ type: 'setHooksInfoShown' });
          }}
        >
          <span className="text-sm text-text leading-none">
            Your agents now respond in real-time.{' '}
            <span
              className="text-accent cursor-pointer underline"
              onClick={() => {
                setIsHooksInfoOpen(true);
                setHooksTooltipDismissed(true);
                transport.send({ type: 'setHooksInfoShown' });
              }}
            >
              View more
            </span>
          </span>
        </Tooltip>
      )}

      {officeReadOnly && (
        <div className="absolute mobile-safe-top left-1/2 -translate-x-1/2 z-10 text-sm text-text-muted pointer-events-none select-none whitespace-nowrap">
          View only
        </div>
      )}

      {/* A read-only office keeps its toolbar but every control is disabled:
          launching, layout editing and every setting would be refused by the
          server anyway, and a vanished panel read as a bug. */}
      {!isMobile && (
        <BottomToolbar
          readOnly={officeReadOnly}
          isEditMode={editor.isEditMode}
          onToggleEditMode={editor.handleToggleEditMode}
          isSettingsOpen={isSettingsOpen}
          onToggleSettings={() => setIsSettingsOpen((v) => !v)}
          directories={directories}
          onAddDirectory={directoryEditor.add}
          onEditDirectory={directoryEditor.edit}
          terminalAvailable={terminalAvailable}
          terminalUnavailableReason={terminalUnavailableReason}
        />
      )}

      {/* Sky fast-forward (top-right, level with the controls on the left) and
          the music button beside it. One row, so the gap between them stays
          the same whichever sprite (balloon or ISS) the sky button shows. */}
      {!isDebugMode && (
        <div
          className={`flex flex-col items-end ${
            isMobile
              ? 'absolute mobile-safe-top mt-12 right-20 z-20'
              : 'absolute right-24 top-24 z-44'
          }`}
        >
          <div className="flex items-center">
            <MusicButton className="mr-26" />
            <SkyFastForwardButton />
          </div>
          {/* View mode: the only way to change the office's size there. Sits
              under the sky button, a gap (8px) apart. */}
          {viewLocked && (
            <div className="mt-8" style={{ marginRight: SKY_BUTTON_ZOOM_INSET }}>
              <ViewZoomMenu
                step={viewStep}
                maxSteps={viewMaxSteps}
                minSteps={viewMinSteps}
                onStepChange={changeViewStep}
              />
            </div>
          )}
        </div>
      )}
      {/* The auto-review switch, a blimp at the top left of the sky: the mirror of
          the sky button on the right. Desktop and tablet only. */}
      {!isDebugMode && !isMobile && (
        <AutoReviewBlimp readOnly={officeReadOnly} className="absolute left-24 top-24 z-44" />
      )}
      {!isDebugMode && <MergeCelebration />}

      {/* Mobile: Settings floats top-left (the layout editor stays desktop-
            only — its tools are drag/hover-driven). */}
      {isMobile && !isDebugMode && (
        <div data-fit-obstacle="top" className="absolute mobile-safe-top left-8 z-20">
          <Button
            size="sm"
            variant={officeReadOnly ? 'disabled' : isSettingsOpen ? 'active' : 'default'}
            disabled={officeReadOnly}
            title={officeReadOnly ? READ_ONLY_CONTROL_HINT : undefined}
            className="border-border! shadow-pixel"
            onClick={() => setIsSettingsOpen((v) => !v)}
          >
            Settings
          </Button>
        </div>
      )}

      <VersionIndicator
        currentVersion={extensionVersion}
        lastSeenVersion={lastSeenVersion}
        hideUpdateNotice={officeReadOnly}
        onDismiss={handleWhatsNewDismiss}
        onOpenChangelog={handleOpenChangelog}
      />

      {intro && (
        <IntroBubble
          officeState={officeState}
          headline={intro.headline}
          disclosure={intro.disclosure}
          containerRef={containerRef}
          zoom={editor.zoom}
          panRef={editor.panRef}
          installFailed={installFailed}
          installPending={installPending}
          onChoice={handleConsentChoice}
          onClose={handleIntroClose}
          escapeSuppressed={
            isSettingsOpen ||
            isChangelogOpen ||
            isHooksInfoOpen ||
            showMigrationNotice ||
            editor.isEditMode
          }
        />
      )}

      <ConnectionIndicator />
      {showHoneypotStatus && <HoneypotLabel />}
    </div>
  );

  return (
    // Desktop: split view — the office region flexes to fill the space left of
    // the terminal panel. Mobile: a column — the sliding office/terminal track
    // on top, the agent-card bar pinned along the bottom.
    <div
      className={`w-full h-full relative overflow-hidden flex ${isMobile ? 'flex-col' : ''}`}
      style={
        isMobile && keyboard.clampHeight !== null ? { height: keyboard.clampHeight } : undefined
      }
    >
      <NeedsYouEdge agentIds={needsYouIds} />
      {!isMobile && (
        <NeedsYouLog
          entries={needsYouLogEntries(agentTools, terminalDrawer.getName)}
          onSelect={handleCardSelect}
        />
      )}
      {/* Usage strip: a full-width row at the top that TAKES layout space (it is
          nothing, and takes none, until a status-line tap reports a live
          window). Mobile stacks it above the sliding track, so it stays put
          across both pages; desktop wraps the split view in a column below. */}
      {isMobile && (
        <div
          className="shrink-0 bg-bg touch-none"
          style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
        >
          <UsageMeter usage={usage} />
        </div>
      )}
      {isMobile ? (
        <MobileShell
          office={officeRegion}
          shell={mobileShell}
          drawer={terminalDrawer}
          agentIds={agents}
          terminalAgentIds={terminalAgentIds}
          focusedAgentId={focusedAgentId}
          terminalAvailable={terminalAvailable}
          terminalUnavailableReason={terminalUnavailableReason}
          directories={directories}
          onAddDirectory={directoryEditor.add}
          onEditDirectory={directoryEditor.edit}
          onCloseAgent={handleCloseAgent}
          keyboardOpen={keyboard.keyboardOpen}
        />
      ) : (
        <div
          className="flex flex-col flex-1 min-w-0 h-full bg-bg-dark"
          // Home-Screen app (viewport-fit=cover): the page runs under the iPad
          // status bar and home indicator, so the whole column is inset by them.
          // env() is 0 in browser tabs and on desktop.
          style={{
            paddingTop: 'env(safe-area-inset-top, 0px)',
            paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          }}
        >
          <UsageMeter usage={usage} />
          {/* Agent cards: a horizontal row under the usage strip. With a
              terminal, the cards are the terminal panel's tabs (agents with a
              PTY, the shown pane active). Otherwise (VS Code, or a watch-only
              standalone session) the row lists every agent in the office,
              external sessions included — the at-a-glance "who needs
              attention" strip, a click raising the agent's terminal where
              there is one. */}
          {terminalAvailable ? (
            <AgentCardBar
              agentIds={terminalAgentIds}
              activeAgentId={terminalDrawer.shownAgentId}
              getAppearance={terminalDrawer.getAppearance}
              getName={terminalDrawer.getName}
              statusFor={terminalDrawer.statusFor}
              onSelect={terminalDrawer.select}
              onClose={handleCloseAgent}
              onNeedsYou={(id) => setNeedsYouView(id ?? 'all')}
            />
          ) : (
            !isDebugMode && (
              <AgentCardBar
                agentIds={agents}
                focusedAgentId={focusedAgentId}
                getAppearance={terminalDrawer.getAppearance}
                getName={terminalDrawer.getName}
                statusFor={terminalDrawer.statusFor}
                onSelect={handleCardSelect}
                onClose={handleCloseAgent}
                onNeedsYou={(id) => setNeedsYouView(id ?? 'all')}
              />
            )
          )}
          <div className="flex flex-1 min-h-0">
            {officeRegion}

            {/* Standalone with a terminal: terminalAvailable is only ever true when
              the server reports a working PTY to a tokened session, which VS
              Code's surface never does. In flow as a flex sibling so the office
              region reflows beside it instead of being overlaid. */}
            {terminalAvailable && (
              <TerminalDrawer
                agentIds={terminalAgentIds}
                shownAgentId={terminalDrawer.shownAgentId}
                isOpen={terminalDrawer.isOpen}
                onClosePanel={terminalDrawer.close}
                widthPx={terminalDrawer.widthPx}
                onResizeStart={terminalDrawer.onResizeStart}
                onStatusChange={terminalDrawer.onStatusChange}
              />
            )}
          </div>
        </div>
      )}

      <UsageDashboardModal isOpen={isLimitsOpen} onClose={() => setIsLimitsOpen(false)} />
      <RulesModal isOpen={isRulesOpen} onClose={() => setIsRulesOpen(false)} />
      <TestRunsModal isOpen={isTestRunsOpen} onClose={() => setIsTestRunsOpen(false)} />
      <NeedsYouModal
        isOpen={needsYouView !== null}
        onClose={() => setNeedsYouView(null)}
        entries={needsYouEntries}
        onlyAgentId={typeof needsYouView === 'number' ? needsYouView : null}
        onOpenAgent={(id) => {
          setNeedsYouView(null);
          (terminalAvailable ? terminalDrawer.select : handleCardSelect)(id);
        }}
      />
      <AttackLogModal isOpen={isAttackLogOpen} onClose={() => setIsAttackLogOpen(false)} />

      {/* Whiteboard task list. Top level for the same reason as the modal below. */}
      <WhiteboardModal
        isOpen={isWhiteboardOpen}
        initialView={whiteboardView}
        onClose={() => setIsWhiteboardOpen(false)}
      />

      {/* Hooks info modal. Top level, beside the other modals: inside the
          office region it would sit in the mobile shell's transformed track,
          and a transformed ancestor is the containing block of position:
          fixed — the modal would size to the 200%-wide track. */}
      <Modal
        isOpen={isHooksInfoOpen}
        onClose={() => setIsHooksInfoOpen(false)}
        title="Instant Detection is ON"
        zIndex={52}
      >
        <div className="text-base text-text px-10" style={{ lineHeight: 1.4 }}>
          <p className="mb-8">Your Pixel Agents office now reacts in real-time:</p>
          <ul className="mb-8 pl-18 list-disc m-0">
            <li className="text-sm mb-2">Permission prompts appear instantly</li>
            <li className="text-sm mb-2">Turn completions detected the moment they happen</li>
            <li className="text-sm mb-2">Sound notifications play immediately</li>
          </ul>
          <p className="mb-12 text-text-muted">
            This works through Claude Code Hooks, small event listeners that notify Pixel Agents
            whenever something happens in your Claude sessions.
          </p>
          <div className="text-center">
            <button
              onClick={() => setIsHooksInfoOpen(false)}
              className="py-4 px-20 text-lg bg-accent text-white border-2 border-accent rounded-none cursor-pointer shadow-pixel"
            >
              Got it
            </button>
          </div>
          <p className="mt-8 text-xs text-text-muted text-center">
            To disable, go to Settings {'>'} Instant Detection
          </p>
        </div>
      </Modal>
      {/* Rendered at the composition root, not inside a launch surface: the
          drawer that opens it lives in BottomToolbar on desktop and
          MobileAgentBar on mobile, and both close as soon as it appears. */}
      <DirectoryModal
        isOpen={directoryEditor.modal.open}
        editing={directoryEditor.modal.editing}
        error={directoryEditor.error}
        suggestions={directorySuggestions}
        areas={areaLabels}
        assignedAreas={directoryEditor.assignedAreas}
        onSubmit={directoryEditor.submit}
        onDelete={directoryEditor.remove}
        onClose={directoryEditor.close}
      />

      <ChangelogModal
        isOpen={isChangelogOpen}
        onClose={() => setIsChangelogOpen(false)}
        currentVersion={extensionVersion}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        isDebugMode={isDebugMode}
        onToggleDebugMode={handleToggleDebugMode}
        alwaysShowOverlay={alwaysShowOverlay}
        onToggleAlwaysShowOverlay={handleToggleAlwaysShowOverlay}
        ghostHeadlessAgents={ghostHeadlessAgents}
        onToggleGhostHeadlessAgents={handleToggleGhostHeadlessAgents}
        externalAssetDirectories={externalAssetDirectories}
        watchAllSessions={watchAllSessions}
        onToggleWatchAllSessions={() => {
          const newVal = !watchAllSessions;
          setWatchAllSessions(newVal);
          transport.send({ type: 'setWatchAllSessions', enabled: newVal });
        }}
        hooksInstalled={claudeHooksInstalled}
        onToggleHooksEnabled={() => {
          // Toggle the DISPLAYED state (actual install), not the preference: when the two disagree — preference on,
          // nothing installed while consent is pending — toggling the preference would turn hooks OFF for a user
          // asking for ON. No optimistic local update either; both backends answer with the truthful hooksStatus this
          // checkbox renders, so it lands correct instead of flickering when an install fails. The providerId is
          // ECHOED from that row (never originated here), so nothing sends until the row has arrived.
          const [rowProviderId] =
            Object.entries(hooksInstalled).find(([id]) => id === 'claude') ?? [];
          if (rowProviderId !== undefined) {
            transport.send({
              type: 'setHooksEnabled',
              providerId: rowProviderId,
              enabled: !claudeHooksInstalled,
            });
          }
        }}
        showAreas={showAreas}
        onToggleShowAreas={onToggleShowAreas}
        showHoneypotStatus={showHoneypotStatus}
        onToggleShowHoneypotStatus={onToggleShowHoneypotStatus}
        showAreasAvailable={areasAvailable}
        bypassPermissions={bypassPermissions}
        onToggleBypassPermissions={() => {
          const newVal = !bypassPermissions;
          setBypassPermissions(newVal);
          transport.send({ type: 'setBypassPermissions', enabled: newVal });
        }}
        showHostDirectories={showHostDirectories}
        onToggleShowHostDirectories={() => {
          const newVal = !showHostDirectories;
          setShowHostDirectories(newVal);
          transport.send({ type: 'setShowHostDirectories', enabled: newVal });
        }}
        onExportLayout={handleExportLayout}
        onImportLayout={handleImportLayout}
      />

      {showMigrationNotice && (
        <MigrationNotice onDismiss={() => setMigrationNoticeDismissed(true)} />
      )}
    </div>
  );
}

export default App;
