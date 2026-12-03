import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactElement,
} from 'react';
import { createPortal } from 'react-dom';
import { Link, matchPath, useLocation } from 'react-router';

import {
  JOB_STAGE_WORDS,
  type CreatorCommand,
  type Job,
  type QuestionSession as QueuedSession,
} from '@ogm/contracts/browser';

import { Icon } from '../components/Icon';
import { GlassSheet } from '../components/glass';
import { MenuRing } from '../components/MenuCircle';
import { BugSheet, useBugDraft } from '../features/bug-report';
import { JobConversationModal } from '../features/build-chat/JobConversationModal';
import { openConversation } from '../features/build-chat/conversation';
import { resetReviewDrafts } from '../features/commands-inbox/drafts';
import { isTerminal, setJobPaused, useMyJobs } from '../features/build-chat/jobs';
import { DecisionDeck } from '../features/commands-inbox/DecisionDeck';
import {
  useCoreReviewCommands,
  useCreatorCommands,
  useCreatorReviewCommands,
} from '../features/commands-inbox/commands';
import { QuestionSession } from '../features/commands-inbox/QuestionSession';
import { ExecutorThread } from '../features/executor-thread/ExecutorThread';
import {
  closeThread,
  openThread,
  useThreadAccess,
  useThreadPolling,
  useUnreadReplies,
} from '../features/executor-thread/thread';
import { signOut } from '../lib/api/auth';
import { readUpdates, scopedUpdates, useNotify } from '../lib/notify/slice';
import { useSession } from '../lib/api/session';
import { getVolume, onChange, setMuted, setVolume, status } from '../lib/sound';
import { useAdminMe } from '../routes/admin/api';
import { requireAdmin } from '../routes/admin/guard';
import { useGameMenu } from './GameMenu';
import { VolumeCircle } from './VolumeCircle';
import { BuildPanel, combinedPercent, missingReviewTargets } from '../features/worker-builds/BuildTracker';
import { useWorkers } from '../features/worker-builds/useWorkers';
import { commandSource, readOnlyGameIds, withoutGameCommands } from '../features/worker-builds/review-command';
import { useWorkerReviews } from '../features/worker-builds/useWorkerReviews';
import { useAdminReviewGames } from '../features/worker-builds/useAdminReviewGames';
import { useWorkerFinishes, type FinishedWorker } from '../features/worker-builds/useWorkerFinishes';
import { usePastTickets } from '../features/worker-builds/usePastTickets';
import { EditMenu } from '../features/game-menu/EditMenu';
import { BugComposer } from '../features/game-menu/BugComposer';
import { reviewCards, workRows } from '../features/game-menu/model';

const RECENT_BUILD_MS = 5 * 60 * 1000;
const MAX_TRACKED_BUILDS = 100;
const activeBuildsByCreator = new Map<string, Set<string>>();

// The circle whose detail shows in the sheet under the row; one at a time.
type Sheet = 'volume' | 'bug' | 'builds' | 'jobs';

export function StudioMenu() {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const playerPanel = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const wasPaused = useRef(false);
  const traySlot = useRef<HTMLDivElement>(null);
  // The tray keeps one container for the menu's whole life and only that container moves between the studio control
  // and the pause panel's More page, so stateful extras (a pending room invite) never remount on the way.
  const [trayHost] = useState(() => {
    const host = document.createElement('div');
    host.style.display = 'contents';
    return host;
  });
  const location = useLocation();
  const { controls, moreHost, pausePanelVisible, setOpen: setGameMenuOpen, setGlobalOpen } = useGameMenu();
  const [open, setOpen] = useState(false);
  const lastPathname = useRef(location.pathname);
  useEffect(() => {
    if (lastPathname.current !== location.pathname) {
      lastPathname.current = location.pathname;
      setOpen(false);
    }
  }, [location.pathname]);
  // Before paint, so the tray never shows a frame in the place it just left.
  useLayoutEffect(() => {
    const destination = moreHost ?? traySlot.current;
    if (destination && trayHost.parentNode !== destination) destination.appendChild(trayHost);
  });
  const { data: session } = useSession();
  const creatorId = session?.user.id;
  const admin = useAdminMe(Boolean(session));
  const fullMenu =
    !session ||
    (admin.attested !== false && (admin.data?.capability === 'creator' || requireAdmin(admin.data ?? null) === 'ok'));
  useEffect(() => {
    if (open && !fullMenu) playerPanel.current?.querySelector<HTMLElement>('button, a[href]')?.focus();
  }, [open, fullMenu]);
  const adminReviewGames = useAdminReviewGames(
    creatorId,
    admin.attested !== false && requireAdmin(admin.data ?? null) === 'ok',
  );
  const reviewViewKey = `${creatorId ?? 'signed-out'}:${adminReviewGames.data ? 'all' : 'own'}:${admin.data?.capability ?? 'unknown'}`;
  const reviewPrincipal = fullMenu && session ? creatorId : undefined;
  const canCreate = reviewPrincipal !== undefined;
  const builds = useMyJobs();
  const visibleJobs = useMemo(() => (reviewPrincipal ? builds.jobs : []), [reviewPrincipal, builds.jobs]);
  const actionPrincipal = reviewPrincipal;
  const decisions = useCreatorCommands(actionPrincipal);
  const sound = useSyncExternalStore(onChange, status);
  const [volume, setLocalVolume] = useState(getVolume);
  const [announcement, setAnnouncement] = useState('');
  const [buildClock, setBuildClock] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const [sheet, setSheet] = useState<Sheet>();
  const [acknowledged, setAcknowledged] = useState<{
    creatorId: string | undefined;
    finished: readonly FinishedWorker[];
  }>();
  const bugDraft = useBugDraft();
  // The deck belongs to the creator who opened it: another account signed in on this device never sees it.
  const [deck, setDeck] = useState<{ creatorId: string; command: CreatorCommand }>();
  const [questions, setQuestions] = useState<{ creatorId: string; session: QueuedSession }>();
  const isShowcase = Boolean(matchPath('/g/showcase/:id', location.pathname));
  const game = isShowcase ? null : matchPath('/g/:gameId/*', location.pathname);
  const isGameView = Boolean(game || isShowcase);
  const gameId = game?.params.gameId;
  const hasGameControls = Boolean(controls);
  useEffect(() => {
    setGlobalOpen(
      Boolean(isGameView && hasGameControls && new URLSearchParams(location.search).get('mode') !== 'edit' && open),
    );
    return () => setGlobalOpen(false);
  }, [isGameView, hasGameControls, location.search, open, setGlobalOpen]);
  useEffect(() => {
    if (!gameId || !location.state?.openActivity) return;
    setSheet('builds');
    setOpen(true);
  }, [gameId, location.key, location.state, setOpen]);
  const unreadUpdates = useNotify((state) =>
    reviewPrincipal ? scopedUpdates(state, reviewPrincipal, gameId).unread : 0,
  );
  const hasUpdates = useNotify((state) =>
    reviewPrincipal ? scopedUpdates(state, reviewPrincipal, gameId).updates.length > 0 : false,
  );
  const ownedGames = isShowcase || !reviewPrincipal ? [] : builds.games.filter((item) => item.ownerId === creatorId);
  // In a game, builds, reviews and Commands are that game's only; the core's and other games' stay on the library.
  const trackedGames = gameId === undefined ? ownedGames : ownedGames.filter((item) => item.id === gameId);
  const canManageGame =
    canCreate && (!gameId || controls?.editorGameId === gameId || ownedGames.some((item) => item.id === gameId));
  const {
    workers: workerRows,
    feeds: workerFeeds,
    error: workerError,
    loading: workersLoading,
  } = useWorkers(trackedGames, undefined, reviewPrincipal);
  const workers = reviewPrincipal ? workerRows : [];
  const feeds = reviewPrincipal ? workerFeeds : [];
  const reviewGames =
    admin.data?.capability === 'player' && !adminReviewGames.data ? [] : (adminReviewGames.data?.games ?? trackedGames);
  const readOnlyReviewGames = readOnlyGameIds(adminReviewGames.data?.games ?? [], creatorId, admin.data?.capability);
  const reviewData = useWorkerReviews(
    gameId ? reviewGames.filter((item) => item.id === gameId) : reviewGames,
    reviewPrincipal,
  );
  const reviewError = reviewData.error || adminReviewGames.isError;
  const reviewsLoading = reviewData.loading || adminReviewGames.isLoading;
  const reviews = reviewData.reviews;
  const past = usePastTickets(trackedGames, reviewPrincipal);
  const gameReview = useCreatorReviewCommands(reviewPrincipal, Boolean(adminReviewGames.data));
  const allCore = useCoreReviewCommands(reviewPrincipal);
  const coreReview =
    gameId === undefined
      ? {
          ...allCore,
          commands:
            gameReview.loading || gameReview.error
              ? []
              : withoutGameCommands(allCore.commands, [
                  ...gameReview.commands,
                  ...(gameReview.decisionIds ?? []).map((decision_id) => ({ decision_id })),
                ]),
        }
      : { commands: [], targets: [], error: false, loading: false };
  const reviewScopeReady =
    !admin.isLoading && !adminReviewGames.isLoading && !(admin.data?.capability === 'player' && !adminReviewGames.data);
  const reviewCommands = [
    ...gameReview.commands.filter(
      (command) => reviewScopeReady && (gameId === undefined || command.game_id === gameId),
    ),
    ...coreReview.commands,
  ];
  const { finished, dismiss: dismissFinished } = useWorkerFinishes(workers, feeds, reviewPrincipal);
  const visibleFinished =
    isShowcase || !reviewPrincipal
      ? []
      : gameId
        ? finished.filter(({ ticket }) => ticket.startsWith(gameId + ':'))
        : finished;
  const gameTitles = useMemo(() => new Map(builds.games.map(({ id, title }) => [id, title])), [builds.games]);
  const visibleBuilds = useMemo(() => recentBuilds(visibleJobs), [visibleJobs, buildClock]);
  // Status: every game the creator owns, live or not, with its running builds and what waits on them.
  const buildGroups = useMemo(
    () => statusGroups(groupBuilds(visibleBuilds, gameTitles), ownedGames),
    [gameTitles, ownedGames, visibleBuilds],
  );
  const buildingJobs = useMemo(() => visibleJobs.filter(isBuilding), [visibleJobs]);
  // The badge counts every open player-facing decision across the creator's games, and each game's quick voice chat
  // as one entry; red when a decision blocks its build.
  const openDecisions = decisions.commands.length + decisions.sessions.length;
  const blocked = canCreate && decisions.commands.some((command) => command.blocking);
  // The instance owner's thread with the Executor. A reply only raises a count, never text over the screen; its text
  // shows when the owner opens the thread.
  const threadAccess = useThreadAccess(isShowcase ? undefined : reviewPrincipal);
  useThreadPolling(reviewPrincipal, threadAccess);
  const unreadReplies = useUnreadReplies(threadAccess ? reviewPrincipal : undefined);
  const pendingReviews =
    reviews.length +
    reviewCommands.length +
    coreReview.targets.length +
    missingReviewTargets(workers, reviews, reviewCommands).length;
  // In a game's editor the menu is the paused modal (#1326): its badge counts only what is ready for review.
  const isEdit =
    gameId !== undefined &&
    new URLSearchParams(location.search).get('mode') === 'edit' &&
    admin.attested !== false &&
    admin.data?.capability === 'creator' &&
    (controls?.editorGameId === gameId || ownedGames.some((game) => game.id === gameId));
  useEffect(() => {
    if (isEdit) setGameMenuOpen(open);
  }, [isEdit, open, setGameMenuOpen]);
  useEffect(() => {
    if (isEdit) return () => setGameMenuOpen(false);
  }, [isEdit, setGameMenuOpen]);
  const editTargets = [...missingReviewTargets(workers, reviews, reviewCommands), ...coreReview.targets];
  const editSessions = !canCreate
    ? []
    : gameId
      ? decisions.sessions.filter((item) => item.game_id === gameId)
      : decisions.sessions;
  const editDecisions = (canCreate ? decisions.commands : []).filter(
    (command) => !gameId || commandSource(command) === gameId,
  );
  const decisionKeys = new Set(editDecisions.map((command) => `${commandSource(command)}:${command.decision_id}`));
  const editCards = canCreate
    ? reviewCards(
        reviews,
        reviewCommands.filter(
          (command) =>
            (commandSource(command) === 'core' || command.text_only !== true) &&
            !decisionKeys.has(`${commandSource(command)}:${command.decision_id}`),
        ),
        editTargets,
        workers,
      )
    : [];
  const editRows = trackedGames.flatMap(({ id }) =>
    workRows(
      id,
      workers,
      visibleJobs,
      new Set(
        [...reviewCommands, ...decisions.commands]
          .filter((command) => commandSource(command) === id)
          .flatMap((command) => (command.ticket ? [command.ticket] : [])),
      ),
    ),
  );
  const editBadge = editCards.length + editDecisions.length + editSessions.length;
  const describedDecisions = gameId ? editDecisions.length + editSessions.length : openDecisions;
  const menuBadge = editBadge + unreadReplies + visibleFinished.length + unreadUpdates;
  const runningCount = workers.filter((worker) => worker.state !== 'human-review').length;
  const badge = canCreate ? menuBadge + runningCount : 0;
  const threadCommands = useMemo(
    // In a game, that game's Commands and the core's; on the library, all of them.
    () =>
      gameId === undefined
        ? decisions.commands
        : decisions.commands.filter((command) => 'source' in command || command.game_id === gameId),
    [decisions.commands, gameId],
  );

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target;
      if (
        !(target instanceof Node) ||
        root.current?.contains(target) ||
        (target instanceof Element &&
          target.closest('[data-studio-menu-boundary], .job-conversation-backdrop, .worker-review-sheet-backdrop'))
      ) {
        return;
      }
      setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open, setOpen]);

  useEffect(() => {
    if (pausePanelVisible) {
      wasPaused.current = true;
      setOpen(false);
    } else if (wasPaused.current) {
      trigger.current?.focus();
      wasPaused.current = false;
    }
  }, [pausePanelVisible]);

  useEffect(() => {
    if (wasOpen.current && !open) {
      setSheet(undefined);
      if (!pausePanelVisible) {
        trigger.current?.focus();
        wasOpen.current = false;
      }
    }
    if (open) wasOpen.current = true;
  }, [open, sheet, pausePanelVisible]);

  useEffect(() => {
    if (deck && deck.creatorId !== creatorId) setDeck(undefined);
  }, [creatorId, deck]);

  useEffect(() => {
    if (questions && questions.creatorId !== creatorId) setQuestions(undefined);
  }, [creatorId, questions]);

  useEffect(() => {
    if (!creatorId) return;
    const messages = buildAnnouncements(creatorId, visibleJobs, buildingJobs, gameTitles);
    if (messages.length > 0) setAnnouncement(messages.join('. '));
  }, [buildingJobs, visibleJobs, creatorId, gameTitles]);

  useEffect(() => {
    const nextExpiry = nextRecentBuildExpiry(visibleJobs);
    if (nextExpiry === undefined) return;
    const timer = window.setTimeout(
      () => setBuildClock((current) => current + 1),
      Math.max(0, nextExpiry - Date.now() + 1),
    );
    return () => window.clearTimeout(timer);
  }, [buildClock, visibleJobs]);

  const changeVolume = (next: number) => {
    setLocalVolume(next);
    setVolume(next);
  };
  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      resetReviewDrafts();
    } catch {
      setAnnouncement('Sign out failed. Try again.');
      setSigningOut(false);
    }
  };
  const close = () => setOpen(false);
  const gamePath = gameId === undefined ? undefined : `/g/${encodeURIComponent(gameId)}`;
  const toggleSheet = (next: Sheet) => setSheet((current) => (current === next ? undefined : next));
  const acknowledgeBuilds = () => {
    readUpdates(gameId);
    if (visibleFinished.length)
      setAcknowledged((prior) => ({
        creatorId,
        finished: [...(prior && prior.creatorId === creatorId ? prior.finished : []), ...visibleFinished],
      }));
    dismissFinished(visibleFinished.map((item) => item.ticket));
  };

  const buildsDone = visibleBuilds.length > 0 && visibleBuilds.every((job) => job.state === 'done');
  const buildsPercent =
    visibleBuilds.length === 0
      ? 0
      : Math.round(visibleBuilds.reduce((total, job) => total + buildPercent(job), 0) / visibleBuilds.length);
  const menuProgress = combinedPercent(workers) ?? (visibleBuilds.length ? buildsPercent : undefined);

  // Nearest the menu button first; the row runs right to left.
  const circles: ReactElement[] = [];
  // Inside the pause panel's More page, actions the panel itself offers (Leave, Edit) and Sound are not repeated.
  const inPause = moreHost !== null;
  const trayOpen = open || inPause;
  if (controls) circles.push(...controls.extras);
  if (canCreate && buildGroups.length > 0) {
    circles.push(
      <button
        key="jobs"
        type="button"
        className="menu-circle"
        data-done={buildsDone}
        aria-label={visibleBuilds.length > 0 ? `Jobs: ${buildsPercent}%` : 'Status'}
        aria-expanded={sheet === 'jobs'}
        aria-controls="studio-menu-jobs"
        onClick={() => toggleSheet('jobs')}
      >
        <Icon name="versions" />
      </button>,
    );
  }
  if (
    canCreate &&
    (hasUpdates ||
      (reviewPrincipal &&
        acknowledged &&
        acknowledged.creatorId === reviewPrincipal &&
        acknowledged.finished.length > 0) ||
      visibleFinished.length > 0 ||
      sheet === 'builds' ||
      workers.length > 0 ||
      reviews.length > 0 ||
      reviewCommands.length > 0 ||
      coreReview.targets.length > 0 ||
      past.tickets.length > 0 ||
      workerError ||
      reviewError ||
      gameReview.error ||
      coreReview.error ||
      past.error)
  ) {
    circles.push(
      <button
        key="builds"
        type="button"
        className="menu-circle"
        data-worker-builds="true"
        aria-label={`${workers.length} ${workers.length === 1 ? 'build' : 'builds'} running${unreadUpdates ? `, ${unreadUpdates} new ${unreadUpdates === 1 ? 'update' : 'updates'}` : ''}`}
        aria-expanded={sheet === 'builds'}
        aria-controls="studio-menu-builds"
        onClick={() => {
          acknowledgeBuilds();
          toggleSheet('builds');
        }}
      >
        <Icon name="versions" />
        <span className="studio-menu-badge" aria-hidden="true">
          {pendingReviews +
            visibleFinished.length +
            workers.filter((worker) => worker.state !== 'human-review').length +
            unreadUpdates}
        </span>
      </button>,
    );
  }
  const volumeCircle = (
    <VolumeCircle
      key="volume"
      sound={sound}
      volume={volume}
      onVolume={changeVolume}
      onMute={setMuted}
      sliderOpen={sheet === 'volume'}
      onSlider={() => {
        setOpen(true);
        setSheet('volume');
      }}
    />
  );
  if (!inPause) circles.push(volumeCircle);
  if (session)
    circles.push(<MenuLink key="catalogue" label="Catalogue" icon="games" to="/all/catalogue" close={close} />);
  // Extras stay mounted while folded and move to the pause panel's More page without losing in-flight state.
  const renderedCircles = fullMenu ? (trayOpen && !inPause ? circles : (controls?.extras ?? [])) : [];

  let sheetContent: ReactElement | null = null;
  if (sheet === 'volume') {
    sheetContent = (
      <div id="studio-menu-volume" className="studio-menu-volume">
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          aria-label="Volume"
          value={volume}
          onChange={(event) => changeVolume(Number(event.target.value))}
        />
      </div>
    );
  } else if (sheet === 'bug') {
    // A report that finishes after another circle was tapped must not close that circle's sheet.
    sheetContent = controls?.bug ? (
      <BugComposer
        fileBug={controls.bug.file}
        log={controls.bug.readLog()}
        captureStills={controls.bug.captureStills}
        onBack={() => setSheet(undefined)}
      />
    ) : (
      <BugSheet draft={bugDraft} close={() => setSheet((current) => (current === 'bug' ? undefined : current))} />
    );
  } else if (sheet === 'builds') {
    sheetContent = (
      <BuildPanel
        key={reviewPrincipal ? reviewViewKey : 'no-review'}
        creatorId={reviewPrincipal}
        gameId={gameId}
        workers={workers}
        reviews={reviews}
        commands={reviewCommands}
        readOnlyReviewGames={readOnlyReviewGames}
        coreTargets={coreReview.targets}
        past={past.tickets}
        historyError={past.error}
        workerError={workerError}
        reviewError={reviewError || gameReview.error || coreReview.error}
        reviewLoading={builds.isLoading || workersLoading || reviewsLoading || gameReview.loading || coreReview.loading}
        historyLoading={past.loading}
        jobs={visibleJobs}
        finished={[
          ...new Map(
            [
              ...(reviewPrincipal && acknowledged && acknowledged.creatorId === reviewPrincipal
                ? acknowledged.finished
                : []),
              ...visibleFinished,
            ].map((item) => [item.ticket, item]),
          ).values(),
        ]}
        id="studio-menu-builds"
      />
    );
  } else if (sheet === 'jobs' && buildGroups.length > 0) {
    sheetContent = (
      <ul id="studio-menu-jobs" className="studio-menu-builds" aria-label="Build progress">
        {buildGroups.map((group) => (
          <li key={group.gameId}>
            <div className="studio-menu-build-group" role="group" aria-label={`${group.title} builds`}>
              <div className="studio-menu-build-heading">
                <strong>{group.title}</strong>
                {group.live ? (
                  <Link to={`/g/${encodeURIComponent(group.gameId)}`} onClick={close}>
                    Live
                  </Link>
                ) : null}
                {group.playable ? (
                  <Link to={buildPath(group.playable)} onClick={close}>
                    Ready to try
                  </Link>
                ) : null}
              </div>
              <ul>
                {decisions.commands
                  .filter((command) => command.game_id === group.gameId)
                  .map((command) => (
                    <li key={command.decision_id} className="studio-menu-job-row">
                      <button
                        className="studio-menu-job"
                        data-action-needed="true"
                        data-blocking={command.blocking}
                        type="button"
                        onClick={() => {
                          trigger.current?.focus();
                          close();
                          if (creatorId) setDeck({ creatorId, command });
                        }}
                      >
                        <strong>{command.summary ?? command.title}</strong>
                        <span className="studio-menu-job-state">Waiting on you</span>
                      </button>
                    </li>
                  ))}
                {group.jobs.map((job) => {
                  const state = menuJobState(job);
                  const percent = buildPercent(job);
                  return (
                    <li key={job.id} className="studio-menu-job-row">
                      <button
                        className="studio-menu-job"
                        data-status={state}
                        data-success={job.state === 'done'}
                        data-action-needed={(job.openRequestCount ?? 0) > 0}
                        type="button"
                        onClick={() => {
                          close();
                          openConversation(job.id);
                        }}
                      >
                        <strong>{job.plan.title}</strong>
                        <span className="studio-menu-job-state">{menuJobStateLabel(state)}</span>
                        <span className="studio-menu-job-stage">{buildStage(job)}</span>
                        <span className="studio-menu-job-percent">{percent}%</span>
                        <span className="studio-menu-job-progress" aria-hidden="true">
                          <span style={{ width: `${percent}%` }} />
                        </span>
                      </button>
                      <PauseControl job={job} />
                    </li>
                  );
                })}
              </ul>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  const tray = (
    <div className={`studio-menu-tray${inPause ? '' : ' is-global'}`} data-gm-overlay-allowed hidden={!trayOpen}>
      <div id="studio-menu-actions" className="studio-menu-row" role="group" aria-label="Menu">
        {renderedCircles.map((circle, index) => (
          <span key={circle.key} className="studio-menu-slot" style={{ '--i': index } as CSSProperties}>
            {circle}
            {!inPause && menuOptionLabel(String(circle.key ?? '')) ? (
              <span className="studio-menu-option-label">{menuOptionLabel(String(circle.key ?? ''))}</span>
            ) : null}
          </span>
        ))}
      </div>
      {inPause && trayOpen && sheetContent ? <div className="studio-menu-sheet">{sheetContent}</div> : null}
    </div>
  );

  return (
    <div ref={root} className="studio-menu-control">
      <button
        ref={trigger}
        type="button"
        className="studio-menu-button"
        hidden={pausePanelVisible}
        aria-hidden={open || undefined}
        tabIndex={open ? -1 : undefined}
        data-game-play={Boolean(isGameView && controls)}
        data-building={canCreate && buildingJobs.length > 0}
        data-blocking={blocked}
        aria-label="Menu"
        aria-describedby={badge > 0 || menuProgress !== undefined ? 'studio-menu-requests' : undefined}
        aria-expanded={open}
        aria-controls="studio-menu-panel"
        onClick={() => {
          setOpen((current) => !current);
          setSheet(undefined);
        }}
      >
        <span className="studio-menu-ring" aria-hidden="true" />
        <Icon name="menu" />
        {badge > 0 && !open ? (
          <span className="studio-menu-badge" aria-hidden="true">
            {badge}
          </span>
        ) : null}
      </button>
      {badge > 0 || menuProgress !== undefined ? (
        <span id="studio-menu-requests" className="sr">
          {[
            describedDecisions > 0
              ? `${describedDecisions} ${describedDecisions === 1 ? 'decision needs' : 'decisions need'} your answer`
              : '',
            unreadReplies > 0 ? `${unreadReplies} new ${unreadReplies === 1 ? 'reply' : 'replies'}` : '',
            unreadUpdates > 0 ? `${unreadUpdates} new ${unreadUpdates === 1 ? 'update' : 'updates'}` : '',
            editCards.length > 0 ? `${editCards.length} ${editCards.length === 1 ? 'review' : 'reviews'}` : '',
            visibleFinished.length > 0 ? `${visibleFinished.length} completed builds` : '',
            runningCount > 0 ? `${runningCount} ${runningCount === 1 ? 'build' : 'builds'} running` : '',
            menuProgress !== undefined ? `${menuProgress}% build progress` : '',
          ]
            .filter(Boolean)
            .join(', ')}
        </span>
      ) : null}
      <span className="sr" role="status" aria-live="polite">
        {announcement}
      </span>
      {!inPause && !fullMenu && open ? (
        <div ref={playerPanel} className="ogm-glass-scrim game-menu-shade" data-gm-overlay-allowed>
          <GlassSheet
            id="studio-menu-panel"
            className="game-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            onKeyDown={(event) => {
              if (event.key === 'Escape') close();
              if (event.key !== 'Tab') return;
              const items = [
                ...event.currentTarget.querySelectorAll<HTMLElement>(
                  'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled])',
                ),
              ];
              const first = items[0];
              const last = items.at(-1);
              if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last?.focus();
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first?.focus();
              }
            }}
          >
            <div className="game-menu-head">
              <h2>Menu</h2>
            </div>
            {sheet === 'bug' ? (
              sheetContent
            ) : (
              <div className="game-menu-body is-play">
                <button className="game-menu-big is-go" type="button" onClick={close}>
                  Resume
                </button>
                {controls?.actions.find((action) => action.id === 'games') ? (
                  <button
                    className="game-menu-big"
                    type="button"
                    onClick={() => {
                      close();
                      controls.actions.find((action) => action.id === 'games')?.onSelect();
                    }}
                  >
                    Exit
                  </button>
                ) : (
                  <Link className="game-menu-big" to="/all" onClick={close}>
                    Exit
                  </Link>
                )}
                <button className="game-menu-big" type="button" onClick={() => setSheet('bug')}>
                  Report a bug
                </button>
              </div>
            )}
          </GlassSheet>
        </div>
      ) : null}
      {!inPause && fullMenu ? (
        <EditMenu
          key={reviewPrincipal ? reviewViewKey : 'no-review'}
          open={open}
          onClose={close}
          cards={editCards}
          sessions={editSessions}
          decisions={editDecisions}
          rows={editRows}
          inbox={{
            workers,
            reviews,
            commands: reviewCommands,
            readOnlyReviewGames,
            targets: editTargets,
            error: reviewError || gameReview.error || coreReview.error,
            incomplete:
              builds.isLoading ||
              workersLoading ||
              reviewsLoading ||
              gameReview.loading ||
              coreReview.loading ||
              workerError,
          }}
          creatorId={reviewPrincipal}
          gamePath={gamePath}
          title={(gameId && gameTitles.get(gameId)) || 'Menu'}
          onBug={() => toggleSheet('bug')}
          onActivity={() => {
            if (canCreate) acknowledgeBuilds();
            setSheet('builds');
          }}
          showUtilities={sheet === 'builds'}
          utility={<div ref={traySlot} style={{ display: 'contents' }} />}
          sheet={sheetContent}
          admin={requireAdmin(admin.data ?? null) === 'ok'}
          canCreate={canManageGame}
          signedIn={Boolean(session)}
          signingOut={signingOut}
          actions={controls?.actions ?? []}
          extras={[]}
          onQuestions={(item) => {
            trigger.current?.focus();
            close();
            if (creatorId) setQuestions({ creatorId, session: item });
          }}
          onDecision={(command) => {
            trigger.current?.focus();
            close();
            if (creatorId) setDeck({ creatorId, command });
          }}
          onAsk={
            threadAccess
              ? () => {
                  close();
                  openThread();
                }
              : undefined
          }
          onSignOut={() => void handleSignOut()}
        />
      ) : null}
      {createPortal(tray, trayHost)}
      {canCreate && reviewPrincipal ? <JobConversationModal /> : null}
      {canCreate && threadAccess && creatorId ? (
        <ExecutorThread
          creatorId={creatorId}
          title={(gameId && gameTitles.get(gameId)) || 'Executor'}
          context={{
            ...(gameId ? { game_id: gameId } : {}),
            screen: location.pathname.slice(0, 300),
          }}
          commands={threadCommands}
          onOpenCommand={(command) => {
            closeThread();
            setDeck({ creatorId, command });
          }}
        />
      ) : null}
      {deck && deck.creatorId === reviewPrincipal ? (
        <DecisionDeck commands={decisions.commands} first={deck.command} onClose={() => setDeck(undefined)} />
      ) : null}
      {questions && questions.creatorId === reviewPrincipal ? (
        <QuestionSession
          session={questions.session}
          creatorId={questions.creatorId}
          onClose={() => setQuestions(undefined)}
        />
      ) : null}
    </div>
  );
}

function menuOptionLabel(key: string): string | undefined {
  const labels: Record<string, string> = {
    decisions: 'Needs you',
    jobs: 'Jobs',
    builds: 'Activity',
    ask: 'Ask',
    energy: 'Energy',
    volume: 'Sound',
    versions: 'Versions',
    publish: 'Publish',
    rollback: 'Rollback',
    catalogue: 'Catalogue',
    credits: 'Credits',
    admin: 'Admin',
    'sign-out': 'Sign out',
  };
  return labels[key];
}

function MenuLink({ label, icon, to, close }: { label: string; icon: string; to: string; close(): void }) {
  return (
    <Link className="menu-circle" aria-label={label} to={to} onClick={close}>
      <MenuRing />
      <Icon name={icon} />
    </Link>
  );
}

function recentBuilds(jobs: readonly Job[], now = Date.now()): Job[] {
  return jobs.filter((job) => {
    if (!isTerminal(job.state)) return true;
    const finishedAt = Date.parse(job.terminalAt ?? job.updatedAt);
    return Number.isFinite(finishedAt) && now - finishedAt <= RECENT_BUILD_MS;
  });
}

type BuildGroup = { gameId: string; title: string; jobs: Job[]; playable?: Job; live?: boolean };
type MenuJobState = 'not-started' | 'active' | 'paused' | 'parked' | 'finished';

function groupBuilds(jobs: readonly Job[], names: ReadonlyMap<string, string | undefined>): BuildGroup[] {
  const groups = new Map<string, BuildGroup>();
  for (const job of jobs) {
    const group = groups.get(job.gameId) ?? {
      gameId: job.gameId,
      title: buildName(job, names),
      jobs: [],
    };
    group.jobs.push(job);
    if (job.state === 'done' && job.kind !== 'scope' && group.playable === undefined) group.playable = job;
    groups.set(job.gameId, group);
  }
  return [...groups.values()];
}

// The build groups, then each owned game with nothing building, so the sheet answers "is everything live?" per game.
function statusGroups(
  groups: BuildGroup[],
  owned: readonly { id: string; title?: string; live?: boolean }[],
): BuildGroup[] {
  const live = new Map(owned.map((game) => [game.id, game.live === true]));
  const shown = new Set(groups.map((group) => group.gameId));
  return [
    ...groups.map((group) => ({ ...group, live: live.get(group.gameId) ?? false })),
    ...owned
      .filter((game) => !shown.has(game.id))
      .map((game) => ({ gameId: game.id, title: game.title ?? game.id, jobs: [], live: game.live === true })),
  ];
}

function buildPath(job: Job): string {
  return `/g/${encodeURIComponent(job.gameId)}?v=${encodeURIComponent(job.branchId)}`;
}

function menuJobState(job: Job): MenuJobState {
  if (isTerminal(job.state)) return 'finished';
  if (job.stage === 'parked') return 'parked';
  if (job.stage === 'paused' || job.stage === 'out_of_budget') return 'paused';
  if (
    job.state === 'queued' ||
    job.state === 'admitted' ||
    job.state === 'filed' ||
    job.stage === 'queued_ogm' ||
    job.stage === 'waiting_capacity' ||
    job.stage === 'waiting_provider'
  ) {
    return 'not-started';
  }
  return 'active';
}

// A build aiur can pause: its ticket is filed and its agent is not held by the budget. Resume undoes only a pause made here.
function pauseAction(job: Job): 'pause' | 'resume' | null {
  if (!job.aiurRepo || typeof job.aiurIssueNumber !== 'number') return null;
  if (!['filed', 'running'].includes(job.state)) return null;
  if (job.pausedReason === 'admin') return 'resume';
  if (job.pausedReason !== null || job.stage === 'parked') return null;
  return 'pause';
}

function PauseControl({ job }: { job: Job }): ReactElement | null {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const action = pauseAction(job);
  if (action === null) return null;
  return (
    <>
      <button
        className="studio-menu-job-control"
        type="button"
        aria-label={`${action === 'pause' ? 'Pause' : 'Resume'} ${job.plan.title}`}
        disabled={pending}
        onClick={() => {
          setPending(true);
          setFailed(false);
          setJobPaused(job.id, action === 'pause')
            .catch(() => setFailed(true))
            .finally(() => setPending(false));
        }}
      >
        <Icon name={action === 'pause' ? 'pause' : 'play'} />
      </button>
      {failed ? (
        <span className="studio-menu-job-error" role="alert">
          {action === 'pause' ? "Couldn't pause" : "Couldn't resume"}
        </span>
      ) : null}
    </>
  );
}

function isBuilding(job: Job): boolean {
  if (isTerminal(job.state)) return false;
  if (job.stage) return job.stage === 'building' || job.stage === 'final_tests' || job.stage === 'fixing';
  return job.state === 'running';
}

function menuJobStateLabel(state: MenuJobState): string {
  return {
    'not-started': 'Not started',
    active: 'Active',
    paused: 'Paused',
    parked: 'Parked',
    finished: 'Finished',
  }[state];
}

function nextRecentBuildExpiry(jobs: readonly Job[], now = Date.now()): number | undefined {
  const expiries = jobs.flatMap((job) => {
    if (!isTerminal(job.state)) return [];
    const finishedAt = Date.parse(job.terminalAt ?? job.updatedAt);
    const expiry = finishedAt + RECENT_BUILD_MS;
    return Number.isFinite(expiry) && expiry > now ? [expiry] : [];
  });
  return expiries.length > 0 ? Math.min(...expiries) : undefined;
}

function buildAnnouncements(
  creatorId: string,
  jobs: readonly Job[],
  active: readonly Job[],
  names: ReadonlyMap<string, string | undefined>,
): string[] {
  const known = activeBuildsByCreator.get(creatorId) ?? new Set<string>();
  const messages: string[] = [];
  for (const job of active) {
    if (known.has(job.id)) continue;
    known.add(job.id);
    messages.push(`Building ${buildName(job, names)}`);
  }
  for (const job of jobs) {
    if (isTerminal(job.state) && known.delete(job.id)) {
      messages.push(`Finished building ${buildName(job, names)}`);
    }
  }
  while (known.size > MAX_TRACKED_BUILDS) known.delete(known.values().next().value!);
  if (known.size > 0) activeBuildsByCreator.set(creatorId, known);
  else activeBuildsByCreator.delete(creatorId);
  return messages;
}

function buildName(job: Job, names: ReadonlyMap<string, string | undefined>): string {
  return names.get(job.gameId) ?? job.plan.title;
}

function buildStage(job: Job): string {
  if (job.stageText) return job.stageText;
  if (job.stage) return JOB_STAGE_WORDS[job.stage];
  return job.state === 'done' ? 'Ready to try' : 'Building';
}

function buildPercent(job: Job): number {
  return job.state === 'done' ? 100 : (job.progressPercent ?? 0);
}
