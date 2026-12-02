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
import { MenuRing } from '../components/MenuCircle';
import { BugButton, BugSheet, useBugDraft } from '../features/bug-report';
import { EnergyButton, EnergyDetail } from '../features/energy/EnergyButton';
import { ResourceChip } from '../features/energy/ResourceChip';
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
import { readUpdates } from '../lib/notify/slice';
import { useSession } from '../lib/api/session';
import { getVolume, onChange, setMuted, setVolume, status } from '../lib/sound';
import { useAdminMe } from '../routes/admin/api';
import { requireAdmin } from '../routes/admin/guard';
import { useGameMenu, type GameMenuAction } from './GameMenu';
import { VolumeCircle } from './VolumeCircle';
import { BuildPanel, missingReviewTargets } from '../features/worker-builds/BuildTracker';
import { useWorkers } from '../features/worker-builds/useWorkers';
import { commandSource, readOnlyGameIds, withoutGameCommands } from '../features/worker-builds/review-command';
import { useWorkerReviews } from '../features/worker-builds/useWorkerReviews';
import { useAdminReviewGames } from '../features/worker-builds/useAdminReviewGames';
import { useWorkerFinishes, type FinishedWorker } from '../features/worker-builds/useWorkerFinishes';
import { usePastTickets } from '../features/worker-builds/usePastTickets';
import { EditMenu } from '../features/game-menu/EditMenu';
import { NeedsYou } from '../features/game-menu/NeedsYou';
import { reviewCards, workRows } from '../features/game-menu/model';

const RECENT_BUILD_MS = 5 * 60 * 1000;
const MAX_TRACKED_BUILDS = 100;
const activeBuildsByCreator = new Map<string, Set<string>>();

// The circle whose detail shows in the sheet under the row; one at a time.
type Sheet = 'volume' | 'bug' | 'builds' | 'energy';

export function StudioMenu() {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const libraryClose = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  // On the games list the menu opens from its own button or from the sound control; focus goes back to the opener.
  const openedFromButton = useRef(false);
  const traySlot = useRef<HTMLDivElement>(null);
  // The tray keeps one container for the menu's whole life and only that container moves between the studio control
  // and the pause panel's More page, so stateful extras (a pending room invite) never remount on the way.
  const [trayHost] = useState(() => {
    const host = document.createElement('div');
    host.style.display = 'contents';
    return host;
  });
  const location = useLocation();
  const { controls, open, setOpen, moreHost, pausePanelVisible } = useGameMenu();
  // Before paint, so the tray never shows a frame in the place it just left.
  useLayoutEffect(() => {
    (moreHost ?? traySlot.current)?.appendChild(trayHost);
  }, [moreHost, trayHost]);
  const { data: session } = useSession();
  const creatorId = session?.user.id;
  const admin = useAdminMe(Boolean(session));
  const adminReviewGames = useAdminReviewGames(
    creatorId,
    admin.data?.capability === 'creator' &&
      (admin.data.platformRole === 'admin' || admin.data.platformRole === 'maintainer'),
  );
  const reviewViewKey = `${creatorId ?? 'signed-out'}:${adminReviewGames.data ? 'all' : 'own'}:${admin.data?.capability ?? 'unknown'}`;
  const reviewPrincipal = admin.data?.capability === 'creator' && admin.attested !== false ? creatorId : undefined;
  const canCreate = reviewPrincipal !== undefined;
  const builds = useMyJobs();
  const visibleJobs = useMemo(() => (reviewPrincipal ? builds.jobs : []), [reviewPrincipal, builds.jobs]);
  const actionPrincipal = admin.data?.capability === 'player' ? undefined : reviewPrincipal;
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
  const hasStudioHeader = Boolean(matchPath('/all', location.pathname) || matchPath('/new', location.pathname));
  // Kevin, 2026-12-01: "make menu accessible from game select": the games list shows the menu beside its header.
  const libraryMenu = Boolean(matchPath('/all', location.pathname));
  const gameId = game?.params.gameId;
  useEffect(() => {
    if (!gameId || !location.state?.openActivity) return;
    setSheet('builds');
    setOpen(true);
  }, [gameId, location.key, location.state, setOpen]);
  const ownedGames = isShowcase || !reviewPrincipal ? [] : builds.games.filter((item) => item.ownerId === creatorId);
  // In a game, builds, reviews and Commands are that game's only; the core's and other games' stay on the library.
  const trackedGames = gameId === undefined ? ownedGames : ownedGames.filter((item) => item.id === gameId);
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
  const reviewCommandsAll = [
    ...gameReview.commands.filter(
      (command) => reviewScopeReady && (gameId === undefined || command.game_id === gameId),
    ),
    ...coreReview.commands,
  ];
  // A voice session represents its queued text questions as one entry; do not count those questions again.
  const sessionGames = new Set(decisions.sessions.map((session) => session.game_id));
  const reviewCommands = reviewCommandsAll.filter(
    (command) =>
      'source' in command ||
      command.text_only !== true ||
      command.decision_id.startsWith('report:') ||
      !sessionGames.has(command.game_id),
  );
  const { finished, dismiss: dismissFinished } = useWorkerFinishes(workers, feeds, reviewPrincipal);
  const visibleFinished =
    isShowcase || !reviewPrincipal
      ? []
      : gameId
        ? finished.filter(({ ticket }) => ticket.startsWith(gameId + ':'))
        : finished;
  const gameTitles = useMemo(
    () => new Map([...builds.games, ...(adminReviewGames.data?.games ?? [])].map(({ id, title }) => [id, title])),
    [builds.games, adminReviewGames.data],
  );
  const visibleBuilds = useMemo(() => recentBuilds(visibleJobs), [visibleJobs, buildClock]);
  // Status: every game the creator owns, live or not, with its running builds and what waits on them.
  const buildGroups = useMemo(
    () => statusGroups(groupBuilds(visibleBuilds, gameTitles), ownedGames),
    [gameTitles, ownedGames, visibleBuilds],
  );
  const scopedBuildGroups = isShowcase
    ? []
    : gameId === undefined
      ? buildGroups
      : buildGroups.filter((group) => group.gameId === gameId);
  const buildingJobs = useMemo(() => visibleJobs.filter(isBuilding), [visibleJobs]);
  // Blocking still controls the menu state; its badge uses the approved orange for every open review.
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
    missingReviewTargets(workers, reviews, reviewCommandsAll).length;
  const menuTargets = [...missingReviewTargets(workers, reviews, reviewCommandsAll), ...coreReview.targets];
  const menuDecisions = decisions.commands.filter(
    (command) =>
      (gameId === undefined || commandSource(command) === gameId) &&
      !reviewCommandsAll.some(
        (review) => commandSource(review) === commandSource(command) && review.decision_id === command.decision_id,
      ),
  );
  const menuSessions =
    gameId === undefined ? decisions.sessions : decisions.sessions.filter((session) => session.game_id === gameId);
  const menuBadge = pendingReviews + menuDecisions.length + menuSessions.length;
  // In a game's editor the menu is the paused modal (#1326): its badge counts only what is ready for review.
  const isEdit =
    gameId !== undefined &&
    new URLSearchParams(location.search).get('mode') === 'edit' &&
    admin.attested !== false &&
    admin.data?.capability === 'creator' &&
    (controls?.editorGameId === gameId || ownedGames.some((game) => game.id === gameId));
  const editTargets = isEdit
    ? [...missingReviewTargets(workers, reviews, reviewCommandsAll), ...coreReview.targets]
    : [];
  const editCards = isEdit ? reviewCards(reviews, reviewCommands, editTargets, workers) : [];
  const editSessions = isEdit ? decisions.sessions.filter((item) => item.game_id === gameId) : [];
  const editDecisions = isEdit
    ? decisions.commands.filter(
        (command) =>
          commandSource(command) === gameId &&
          !reviewCommandsAll.some((review) => review.decision_id === command.decision_id),
      )
    : [];
  const editRows = isEdit
    ? workRows(
        gameId,
        workers,
        visibleJobs,
        new Set(
          [...reviewCommands, ...decisions.commands]
            .filter((command) => commandSource(command) === gameId)
            .flatMap((command) => (command.ticket ? [command.ticket] : [])),
        ),
      )
    : [];
  const editBadge = editCards.length + editDecisions.length + editSessions.length;
  // Play mode carries no tickets or agent context, so the button shows no count over a game.
  const badge = canCreate ? (isEdit ? editBadge : isGameView ? 0 : menuBadge) : 0;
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
        (target instanceof Element && target.closest('[data-studio-menu-boundary], .job-conversation-backdrop'))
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
    if (open && libraryMenu && canCreate) libraryClose.current?.focus();
  }, [open, libraryMenu, canCreate]);

  useEffect(() => {
    if (wasOpen.current && !open) {
      setSheet(undefined);
      if (!pausePanelVisible) {
        const soundTrigger =
          hasStudioHeader && !openedFromButton.current
            ? root.current?.querySelector<HTMLButtonElement>('.studio-library-volume button')
            : null;
        (soundTrigger ?? trigger.current)?.focus();
        wasOpen.current = false;
        openedFromButton.current = false;
      }
    }
    if (open) wasOpen.current = true;
  }, [hasStudioHeader, open, sheet, pausePanelVisible]);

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
  // Nearest the menu button first; the row runs right to left.
  const circles: ReactElement[] = [];
  // Inside the pause panel's More page, actions the panel itself offers (Leave, Edit) and Sound are not repeated.
  const inPause = moreHost !== null;
  const trayOpen = open || inPause;
  if (controls) {
    circles.push(
      ...controls.actions
        .filter((action) => !inPause || !action.onPausePanel)
        .map((action) => <MenuAction key={action.id} action={action} close={close} />),
      ...controls.extras,
    );
  }
  if (canCreate && threadAccess) {
    circles.push(
      <button
        key="ask"
        type="button"
        className="menu-circle"
        aria-label={unreadReplies > 0 ? `Ask: ${unreadReplies} new` : 'Ask'}
        onClick={() => {
          trigger.current?.focus();
          close();
          openThread();
        }}
      >
        <MenuRing />
        <Icon name="speak" />
        {unreadReplies > 0 ? (
          <span className="studio-menu-badge" aria-hidden="true">
            {unreadReplies}
          </span>
        ) : null}
      </button>,
    );
  }
  if (session && canCreate) {
    circles.push(<EnergyButton key="energy" open={sheet === 'energy'} onToggle={() => toggleSheet('energy')} />);
  }
  const volumeCircle = (
    <VolumeCircle
      key="volume"
      sound={sound}
      volume={volume}
      onVolume={changeVolume}
      onMute={setMuted}
      sliderOpen={sheet === 'volume'}
      menuOpen={hasStudioHeader && open}
      blocked={hasStudioHeader && blocked}
      building={canCreate && hasStudioHeader && buildingJobs.length > 0}
      onMenu={
        hasStudioHeader
          ? () => {
              setOpen(true);
              setSheet(undefined);
            }
          : undefined
      }
      onSlider={() => {
        setOpen(true);
        setSheet('volume');
      }}
    />
  );
  if (!hasStudioHeader && !inPause) circles.push(volumeCircle);
  circles.push(<BugButton key="bug" open={sheet === 'bug'} onToggle={() => toggleSheet('bug')} />);
  if (gamePath && canCreate) {
    circles.push(
      <MenuLink key="versions" label="Versions" icon="versions" to={`${gamePath}/versions`} close={close} />,
      <MenuLink
        key="publish"
        label="Publish"
        icon="publish"
        to={`${gamePath}/releases?action=publish`}
        close={close}
      />,
      <MenuLink
        key="rollback"
        label="Rollback"
        icon="rollback"
        to={`${gamePath}/releases?action=rollback`}
        close={close}
      />,
    );
  }
  // Game extras can own in-flight operations (for example room creation), so only those controls stay mounted while
  // the tray is folded. The rest of the menu keeps its original open-only DOM lifetime.
  // The pause panel's More page carries only the game's own extras: play mode shows no tickets or agent context (#1326).
  const renderedCircles = trayOpen && !inPause ? circles : (controls?.extras ?? []);
  if (session) {
    circles.push(<MenuLink key="catalogue" label="Catalogue" icon="games" to="/all/catalogue" close={close} />);
    circles.push(<MenuLink key="credits" label="Credits" icon="credits" to="/settings/credits" close={close} />);
    if (requireAdmin(admin.data ?? null) === 'ok') {
      circles.push(<MenuLink key="admin" label="Admin" icon="admin" to="/admin" close={close} />);
    }
    circles.push(
      <button
        key="sign-out"
        type="button"
        className="menu-circle"
        aria-label="Sign out"
        disabled={signingOut}
        onClick={() => void handleSignOut()}
      >
        <MenuRing />
        <Icon name="signOut" />
      </button>,
    );
  }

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
    sheetContent = (
      <BugSheet draft={bugDraft} close={() => setSheet((current) => (current === 'bug' ? undefined : current))} />
    );
  } else if (sheet === 'energy' && session) {
    sheetContent = <EnergyDetail close={close} />;
  } else if (sheet === 'builds' && canCreate && !isShowcase) {
    sheetContent = (
      <>
        <BuildPanel
          key={reviewPrincipal ? reviewViewKey : 'no-review'}
          creatorId={reviewPrincipal}
          gameId={gameId}
          workers={workers}
          past={past.tickets}
          historyError={past.error}
          historyLoading={past.loading}
          jobs={visibleJobs}
          finished={[
            ...(reviewPrincipal && acknowledged && acknowledged.creatorId === reviewPrincipal
              ? acknowledged.finished
              : []),
            ...visibleFinished,
          ]}
          id="studio-menu-builds"
          onClose={() => setSheet(undefined)}
        />
        {scopedBuildGroups.length > 0 ? (
          <ul id="studio-menu-jobs" className="studio-menu-builds" aria-label="Build progress">
            {scopedBuildGroups.map((group) => (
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
        ) : null}
      </>
    );
  }

  const tray = (
    <div className="studio-menu-tray" data-gm-overlay-allowed hidden={!trayOpen}>
      <div
        id={libraryMenu && canCreate ? undefined : 'studio-menu-panel'}
        className="studio-menu-row"
        role="group"
        aria-label="Menu"
        hidden={libraryMenu && canCreate}
      >
        {renderedCircles.map((circle, index) => (
          <span key={circle.key} className="studio-menu-slot" style={{ '--i': index } as CSSProperties}>
            {circle}
          </span>
        ))}
      </div>
      {trayOpen && ((canCreate && !inPause && !isShowcase) || sheetContent) ? (
        <div
          id={libraryMenu && canCreate ? 'studio-menu-panel' : undefined}
          className={libraryMenu ? 'studio-menu-sheet studio-library-sheet' : 'studio-menu-sheet'}
          role={libraryMenu ? 'dialog' : undefined}
          aria-label={libraryMenu ? 'Menu' : undefined}
        >
          {libraryMenu && (
            <header className="studio-library-sheet-head">
              {session && canCreate ? <ResourceChip onToggle={() => toggleSheet('energy')} /> : null}
              <button ref={libraryClose} type="button" aria-label="Close menu" onClick={close}>
                <Icon name="close" />
              </button>
            </header>
          )}
          {canCreate && !inPause && !isShowcase ? (
            <>
              <NeedsYou
                key={reviewPrincipal ? `${reviewViewKey}:${gameId ?? 'all'}` : 'no-review'}
                gameTitles={gameTitles}
                workers={workers}
                reviews={reviews}
                commands={reviewCommands}
                targets={menuTargets}
                decisions={menuDecisions}
                directCommands={decisions.commands}
                sessions={menuSessions}
                readOnlyReviewGames={readOnlyReviewGames}
                error={reviewError || gameReview.error || coreReview.error}
                incomplete={
                  builds.isLoading ||
                  workersLoading ||
                  reviewsLoading ||
                  gameReview.loading ||
                  coreReview.loading ||
                  workerError
                }
                onDecision={(command) => {
                  if (!(window.innerWidth >= 900 && window.innerWidth > window.innerHeight)) {
                    trigger.current?.focus();
                    close();
                  }
                  if (creatorId) setDeck({ creatorId, command });
                }}
                onQuestions={(session) => {
                  if (!(window.innerWidth >= 900 && window.innerWidth > window.innerHeight)) {
                    trigger.current?.focus();
                    close();
                  }
                  if (creatorId) setQuestions({ creatorId, session });
                }}
              />
              <div className={libraryMenu ? 'studio-library-places' : undefined}>
                <button
                  type="button"
                  className="game-menu-mi"
                  onClick={() => {
                    readUpdates(gameId);
                    if (visibleFinished.length)
                      setAcknowledged((prior) => ({
                        creatorId,
                        finished: [
                          ...(prior && prior.creatorId === creatorId ? prior.finished : []),
                          ...visibleFinished,
                        ],
                      }));
                    dismissFinished(visibleFinished.map((item) => item.ticket));
                    toggleSheet('builds');
                  }}
                >
                  <Icon name="activity" /> Activity
                </button>
                {libraryMenu && session ? (
                  <>
                    <Link className="game-menu-mi" to="/all/catalogue" onClick={close}>
                      <Icon name="games" /> Catalogue
                    </Link>
                    {threadAccess ? (
                      <button
                        type="button"
                        className="game-menu-mi"
                        onClick={() => {
                          close();
                          openThread();
                        }}
                      >
                        <Icon name="speak" /> Ask
                      </button>
                    ) : null}
                    <button type="button" className="game-menu-mi" onClick={() => toggleSheet('bug')}>
                      <Icon name="bug" /> Report a bug
                    </button>
                    <Link className="game-menu-mi" to="/settings/credits" onClick={close}>
                      <Icon name="credits" /> Credits
                    </Link>
                    <Link className="game-menu-mi" to="/settings" onClick={close}>
                      <Icon name="settings" /> Settings
                    </Link>
                    {requireAdmin(admin.data ?? null) === 'ok' ? (
                      <Link className="game-menu-mi" to="/admin" onClick={close}>
                        <Icon name="admin" /> Admin
                      </Link>
                    ) : null}
                    <button
                      type="button"
                      className="game-menu-mi"
                      disabled={signingOut}
                      onClick={() => void handleSignOut()}
                    >
                      <Icon name="signOut" /> Sign out
                    </button>
                  </>
                ) : null}
              </div>
            </>
          ) : null}
          {sheetContent}
        </div>
      ) : null}
    </div>
  );

  return (
    <div ref={root} className="studio-menu-control">
      {hasStudioHeader && <div className="studio-library-volume">{volumeCircle}</div>}
      {hasStudioHeader && (
        <span id="studio-header-menu-hint" className="sr">
          Long press or Shift+F10 opens the menu
        </span>
      )}
      <button
        ref={trigger}
        type="button"
        className="studio-menu-button"
        hidden={
          (hasStudioHeader && !libraryMenu) ||
          pausePanelVisible ||
          (isEdit && open) ||
          (controls?.hideButton === true && !open && !blocked)
        }
        data-game-play={Boolean(isGameView && controls)}
        data-library={libraryMenu || undefined}
        data-building={canCreate && buildingJobs.length > 0}
        data-blocking={blocked}
        aria-label="Menu"
        aria-describedby={badge > 0 ? 'studio-menu-requests' : undefined}
        aria-expanded={open}
        aria-controls="studio-menu-panel"
        onClick={() => {
          openedFromButton.current = true;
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
      {isEdit && editBadge > 0 ? (
        <span id="studio-menu-requests" className="sr">
          {editBadge} ready for review
        </span>
      ) : badge > 0 ? (
        <span id="studio-menu-requests" className="sr">
          {badge} {badge === 1 ? 'review' : 'reviews'} open
        </span>
      ) : null}
      <span className="sr" role="status" aria-live="polite">
        {announcement}
      </span>
      <div ref={traySlot} style={{ display: 'contents' }} />
      {isEdit && gamePath ? (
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
          admin={requireAdmin(admin.data ?? null) === 'ok'}
          signedIn={Boolean(session)}
          signingOut={signingOut}
          actions={controls?.actions ?? []}
          extras={controls?.extras ?? []}
          onQuestions={(item) => {
            close();
            if (creatorId) setQuestions({ creatorId, session: item });
          }}
          onDecision={(command) => {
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
      ) : (
        createPortal(tray, trayHost)
      )}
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

function MenuLink({ label, icon, to, close }: { label: string; icon: string; to: string; close(): void }) {
  return (
    <Link className="menu-circle" aria-label={label} to={to} onClick={close}>
      <MenuRing />
      <Icon name={icon} />
    </Link>
  );
}

function MenuAction({ action, close }: { action: GameMenuAction; close(): void }) {
  return (
    <button
      className="menu-circle"
      type="button"
      aria-label={action.label}
      disabled={action.disabled}
      onClick={() => {
        close();
        action.onSelect();
      }}
    >
      <MenuRing />
      <Icon name={action.icon} />
    </button>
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
