import { api } from '../../lib/api/client';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import type { AgreedScope, ScopeChoices } from '@ogm/contracts';
import { GENRE_SUGGESTED_TAGS, suggestedTagsFor } from '@ogm/contracts/browser';

import { registerTestApi } from '../../app/testHook';
import { ScopeChat } from '../../features/scope-chat';
import { AudioStyleStep } from './AudioStyleStep';
import { CatalogueDetailScreen } from '../catalogue-detail/CatalogueDetailScreen';
import { AdjustStep, initialAdjustView } from './AdjustStep';
import { AdjustSummary } from './AdjustSummary';
import { emptyAdjustSelection, countAdjustChoices } from './adjust-selection';
import { loadAdjustInventory } from './adjust-inventory';
import { emptyAdjustSaveState, saveAdjustSelection } from './adjust-save';
import { FontsStep } from './FontsStep';
import { adjustStyleChoices, styleChoices, useAudioStyles, useCatalog, type CatalogPack } from './catalog';
import { OptionTile } from './OptionTile';
import { OtherTile } from './OtherTile';
import { StyleStep } from './StyleStep';
import {
  STEP_ORDER,
  STATIC_STEPS,
  WORLD_OPTIONS,
  choiceLabels,
  scopeChoicesFrom,
  type ChoiceKey,
  type NewGameChoices,
  type Option,
  type StepChoice,
  type StepDefinition,
  type StepKey,
} from './options';
import { useCreateGame } from './useCreateGame';
import { admissionRefusal, admitNewGame, type AdmissionResult } from '../../features/scope-chat/admit';
import './new.css';
import './new-prototype.css';

const VIEW_LABELS: Record<string, string> = {
  iso: 'Isometric',
  topdown: 'Top-down',
  side: 'Side view',
  follow: 'Third person',
  fps: 'First person',
  orbit: 'Orbit',
  fixed: 'Fixed',
};

const PACK_CAMERA_VIEWS: Record<string, string> = {
  isometric: 'iso',
  'top-down': 'topdown',
  'third-person': 'follow',
  'first-person': 'fps',
  side: 'side',
};

const STEP_COLORS: Record<ChoiceKey, string> = {
  genre: 'var(--orange-b)',
  vibe: 'var(--purple-b)',
  family: 'var(--blue-b)',
  sound: 'var(--red-b)',
  world: 'var(--green-b)',
  players: 'var(--aqua-b)',
  view: 'var(--yellow-b)',
};

const PROTOTYPE_STEPS: StepKey[] = [
  'genre',
  'vibe',
  'family',
  'view',
  'world',
  'players',
  'adjust',
  'summary',
  'fonts',
  'talk',
];

const testState: { step: StepKey; picks: NewGameChoices; sessionId?: string } = {
  step: 'genre',
  picks: {},
};
let testApiRegistered = false;

export function NewGameScreen() {
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const [choices, setChoices] = useState<NewGameChoices>({});
  const [fonts, setFonts] = useState<NonNullable<ScopeChoices['fonts']>>({});
  const [adjust, setAdjust] = useState(emptyAdjustSelection);
  const [adjustLocation, setAdjustLocation] = useState<{ setId?: string; packId?: string }>({});
  const [adjustView, setAdjustView] = useState(initialAdjustView);
  const [previewId, setPreviewId] = useState<string>();
  const [summaryReady, setSummaryReady] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const finishInFlight = useRef<Promise<AdmissionResult> | null>(null);
  const adjustSaveState = useRef(emptyAdjustSaveState());
  const [limitFeedback, setLimitFeedback] = useState(0);
  const ensureGame = useCreateGame();
  const catalog = useCatalog();
  const audio = useAudioStyles();
  const families = useMemo(() => styleChoices(catalog.data ?? []), [catalog.data]);
  const adjustStyles = useMemo(() => adjustStyleChoices(catalog.data ?? []), [catalog.data]);
  const audioFamilies = audio.data ?? [];
  const step = validStep(search.get('step'));
  const stepIndex = step === 'sound' ? 2 : PROTOTYPE_STEPS.indexOf(step);
  const selectedFamily = families.find(({ id }) => id === choices.family?.picks[0]);
  const packsDeclareCameras = selectedFamily?.packs.some((pack) => pack.cameras?.length) ?? false;
  const declaredViews = packsDeclareCameras
    ? selectedFamily?.packs.flatMap((pack) =>
        (pack.cameras ?? []).flatMap((camera) => (PACK_CAMERA_VIEWS[camera] ? [PACK_CAMERA_VIEWS[camera]!] : [])),
      )
    : undefined;
  // SmallScaleInt's sprites are drawn isometric, so pack data cannot widen it.
  const availableViews =
    selectedFamily?.id === 'smallscaleint' ? ['iso'] : declaredViews?.length ? declaredViews : selectedFamily?.views;
  const selectedCamera = Object.keys(PACK_CAMERA_VIEWS).find(
    (camera) => PACK_CAMERA_VIEWS[camera] === choices.view?.picks[0],
  );
  // A pack that names no camera fits every camera.
  const fitsCamera = (pack: CatalogPack) =>
    !selectedCamera || !pack.cameras?.length || pack.cameras.includes(selectedCamera);
  const availableSettings = selectedFamily?.packs.some((pack) => pack.settings?.length)
    ? selectedFamily.packs.flatMap((pack) => (fitsCamera(pack) ? (pack.settings ?? []) : []))
    : undefined;
  const allPacks = useMemo(() => families.flatMap((family) => family.packs), [families]);
  const lookPacks = selectedFamily?.packs ?? [];
  const cameraImage = (view: string) => {
    const camera = Object.keys(PACK_CAMERA_VIEWS).find((key) => PACK_CAMERA_VIEWS[key] === view);
    const shows = (pack: CatalogPack) => Boolean(camera && pack.cameras?.includes(camera));
    return (
      thumbnail(lookPacks, packsDeclareCameras ? shows : () => availableViews?.includes(view) ?? false) ??
      thumbnail(allPacks, shows)
    );
  };
  const worldImage = (settings: string[]) => {
    const shows = (pack: CatalogPack) => Boolean(pack.settings?.some((setting) => settings.includes(setting)));
    return thumbnail(lookPacks, (pack) => shows(pack) && fitsCamera(pack)) ?? thumbnail(allPacks, shows);
  };
  const genrePicks = choices.genre?.picks;
  const suggestedTags = useMemo(() => suggestedTagsFor(genrePicks ?? []), [genrePicks]);
  const suggestedBy = STATIC_STEPS.genre.options.find(
    ({ id }) => genrePicks?.includes(id) && GENRE_SUGGESTED_TAGS[id] !== undefined,
  );

  testState.step = step;
  testState.picks = choices;
  useEffect(() => {
    if (testApiRegistered || !window.__ogmHost) return;
    registerTestApi('new', {
      get step() {
        return testState.step;
      },
      get picks() {
        return testState.picks;
      },
      get sessionId() {
        return testState.sessionId;
      },
    });
    testApiRegistered = true;
  }, []);

  const finishOnce = async ({
    sessionId,
    scope,
    attempt,
    start,
    retainDraft,
  }: {
    sessionId: string;
    scope: AgreedScope;
    attempt: number;
    start: 'now' | 'at_reset';
    retainDraft(): void;
  }) => {
    retainDraft();
    let gameId: string;
    try {
      gameId = await ensureGame(choices);
      const inventory = await loadAdjustInventory(adjust, adjustStyles, true);
      await saveAdjustSelection(gameId, adjust, inventory, api, adjustSaveState.current, adjustStyles);
    } catch (error) {
      const refusal = admissionRefusal(error);
      if (refusal) return refusal;
      throw error;
    }
    await api(`/game-drafts/${encodeURIComponent(sessionId)}/attach-game`, {
      method: 'POST',
      json: { gameId },
    });
    await api(`/game-drafts/${encodeURIComponent(sessionId)}/complete`, { method: 'POST' });
    const result = await admitNewGame(
      { gameId, sessionId, scope, attempt, start },
      { request: api, navigate: () => undefined },
    );
    if (result.kind === 'accepted') {
      navigate(`/games?spotlight=${encodeURIComponent(gameId)}`);
    }
    return result;
  };

  const finish: typeof finishOnce = (input) => {
    if (finishInFlight.current) return finishInFlight.current;
    setFinishing(true);
    const pending = finishOnce(input).finally(() => {
      finishInFlight.current = null;
      setFinishing(false);
    });
    finishInFlight.current = pending;
    return pending;
  };

  useEffect(() => {
    if (!limitFeedback) return;
    const timeout = window.setTimeout(() => setLimitFeedback(0), 300);
    return () => window.clearTimeout(timeout);
  }, [limitFeedback]);

  const go = (next: StepKey) => {
    if (next === 'summary') setSummaryReady(false);
    const params = new URLSearchParams(search);
    params.set('step', next);
    setSearch(params);
    setLimitFeedback(0);
  };

  const setChoice = (key: ChoiceKey, next: StepChoice) => {
    setLimitFeedback(0);
    setChoices((current) => ({ ...current, [key]: next }));
  };

  const rejectLimit = () => {
    setLimitFeedback((current) => current + 1);
    window.navigator.vibrate?.(10);
  };

  const toggle = (key: ChoiceKey, id: string, max: number) => {
    const current = choices[key] ?? { picks: [] };
    if (key === 'view') {
      setChoices((currentChoices) => ({
        ...currentChoices,
        view: { picks: current.picks.includes(id) ? [] : [id] },
        world: undefined,
      }));
      return;
    }
    if (current.picks.includes(id)) {
      setChoice(key, { ...current, picks: current.picks.filter((pick) => pick !== id) });
      return;
    }
    if (current.picks.length + (current.other ? 1 : 0) >= max) {
      rejectLimit();
      return;
    }
    setChoice(key, { ...current, picks: max === 1 ? [id] : [...current.picks, id] });
  };

  const back = () => {
    if (finishInFlight.current) return;
    if (step === 'adjust' && previewId) {
      setPreviewId(undefined);
      return;
    }
    if (step === 'adjust' && adjustLocation.packId) {
      setAdjustLocation({ setId: adjustLocation.setId });
      return;
    }
    if (step === 'adjust' && adjustLocation.setId) {
      setAdjustLocation({});
      return;
    }
    if (stepIndex === 0) navigate('/all');
    else go(step === 'sound' ? 'family' : PROTOTYPE_STEPS[stepIndex - 1]!);
  };

  // A Sound step with no carded audio offers no tiles; skip past it rather than show an empty screen.
  useEffect(() => {
    if (step !== 'sound' || audio.isLoading || audioFamilies.length > 0) return;
    go('view');
  }, [audio.isLoading, audioFamilies.length, go, step]);

  const current =
    step === 'talk' || step === 'fonts' || step === 'adjust' || step === 'summary'
      ? undefined
      : stepDefinition(step, families, availableViews, availableSettings, cameraImage, worldImage);
  const selected = current ? (choices[current.key] ?? { picks: [] }) : undefined;
  const count = selected ? selected.picks.length + (selected.other ? 1 : 0) : 0;

  return (
    <section className="new-game-screen">
      <header className="new-game-head">
        <div className="new-head-back">
          <button className="new-back tap-secondary" type="button" onClick={back} disabled={finishing}>
            Back
          </button>
        </div>
        <h1>
          {step === 'talk'
            ? 'Talk it through'
            : step === 'fonts'
              ? 'Fonts'
              : step === 'summary'
                ? 'Start with'
                : step === 'adjust'
                  ? 'Adjust'
                  : current?.title}
        </h1>
        <div className="new-dots" role="img" aria-label={`Step ${stepIndex + 1} of ${PROTOTYPE_STEPS.length}`}>
          {PROTOTYPE_STEPS.map((key, index) => (
            <i className={index < stepIndex ? 'done' : index === stepIndex ? 'now' : ''} key={key} />
          ))}
        </div>
      </header>

      <div
        className="new-game-body"
        data-step={step}
        style={{ '--new-color': STEP_COLORS[step as ChoiceKey] } as CSSProperties & { '--new-color'?: string }}
      >
        {step === 'talk' ? (
          <TalkStep
            choices={choices}
            fonts={fonts}
            familyViews={availableViews}
            renderedChoice={
              selectedFamily?.familyId === 'photoreal' &&
              (selectedFamily.id.startsWith('pack-') ||
                ['realistic-3d-fantasy', 'stylized-nature'].includes(selectedFamily.id))
                ? { id: selectedFamily.id, packs: selectedFamily.packs.map((pack) => pack.id) }
                : undefined
            }
            onFinish={finish}
            onSession={(sessionId) => {
              testState.sessionId = sessionId;
            }}
          />
        ) : step === 'adjust' ? (
          previewId ? (
            <CatalogueDetailScreen
              assetIdOverride={previewId}
              onBack={() => setPreviewId(undefined)}
              onSelectAsset={setPreviewId}
            />
          ) : catalog.isPending ? (
            <p>Loading assets…</p>
          ) : catalog.isError ? (
            <p className="new-retry" role="alert">
              Asset choices are unavailable.{' '}
              <button type="button" onClick={() => void catalog.refetch()}>
                Retry
              </button>
            </p>
          ) : (
            <AdjustStep
              styles={adjustStyles}
              selectedStyleId={choices.family?.picks[0]}
              allowAiGenerated={true}
              selection={adjust}
              onChange={setAdjust}
              onPreview={(asset) => setPreviewId(asset.id)}
              location={adjustLocation}
              onLocationChange={setAdjustLocation}
              view={adjustView}
              onViewChange={setAdjustView}
              worlds={[...choiceLabels('world', choices.world), ...(choices.world?.other ? [choices.world.other] : [])]}
              vibes={[...choiceLabels('vibe', choices.vibe), ...(choices.vibe?.other ? [choices.vibe.other] : [])]}
            />
          )
        ) : step === 'summary' ? (
          <AdjustSummary
            styles={adjustStyles}
            selection={adjust}
            allowAiGenerated={true}
            onEdit={() => {
              setAdjustLocation({});
              go('adjust');
            }}
            onReady={setSummaryReady}
          />
        ) : step === 'fonts' ? (
          <FontsStep
            title={
              [choiceLabels('vibe', choices.vibe)[0], choiceLabels('genre', choices.genre)[0]]
                .filter(Boolean)
                .join(' ') || 'New game'
            }
            subtitle={
              [...choiceLabels('genre', choices.genre), ...choiceLabels('world', choices.world)].join(', ') ||
              'Your game'
            }
            background={selectedFamily?.packs.find((pack) => pack.thumbnailUrl)?.thumbnailUrl}
            allowAiGenerated={true}
            value={fonts}
            onChange={setFonts}
          />
        ) : (
          <>
            <p className="new-ask">{current?.ask}</p>
            {current?.hint ? <p className="new-hint">{current.hint}</p> : null}
            {step === 'sound' ? (
              <AudioStyleStep
                families={audioFamilies}
                selected={selected?.picks ?? []}
                other={selected?.other}
                full={count >= (current?.max ?? 1)}
                onFull={rejectLimit}
                onOtherChange={(other) =>
                  setChoice('sound', { picks: selected?.picks ?? [], ...(other ? { other } : {}) })
                }
                onSelect={(id) => setChoice('sound', { picks: [id] })}
              />
            ) : step === 'family' && catalog.isError ? (
              <p className="new-retry" role="alert">
                Style choices are unavailable.{' '}
                <button type="button" onClick={() => void catalog.refetch()}>
                  Retry
                </button>
              </p>
            ) : step === 'family' ? (
              <StyleStep
                families={catalog.data ?? []}
                selected={selected?.picks ?? []}
                other={selected?.other}
                full={count >= (current?.max ?? 1)}
                suggestedTags={suggestedTags}
                suggestedBy={suggestedBy}
                onFull={rejectLimit}
                onOtherChange={(other) =>
                  setChoices((currentChoices) => ({
                    ...currentChoices,
                    family: { picks: selected?.picks ?? [], ...(other ? { other } : {}) },
                    view: undefined,
                    world: undefined,
                  }))
                }
                onSelect={(id) => {
                  setChoices((currentChoices) => ({
                    ...currentChoices,
                    family: { picks: [id] },
                    view: undefined,
                    world: undefined,
                  }));
                }}
              />
            ) : (
              <div
                className="new-option-grid"
                role="group"
                aria-label={current?.ask}
                data-layout={step === 'view' ? 'rows' : step === 'world' ? 'tiles' : undefined}
              >
                {current?.options.map((item) => (
                  <OptionTile
                    key={item.id}
                    {...item}
                    pressed={selected?.picks.includes(item.id) ?? false}
                    limitFeedback={limitFeedback}
                    onToggle={() => toggle(current.key, item.id, current.max)}
                  />
                ))}
                {current && current.key !== 'view' && current.key !== 'world' ? (
                  <OtherTile
                    title={current.title}
                    value={selected?.other}
                    full={count >= current.max}
                    limitFeedback={limitFeedback}
                    onFull={rejectLimit}
                    onChange={(other) =>
                      setChoice(current.key, { picks: selected?.picks ?? [], ...(other ? { other } : {}) })
                    }
                  />
                ) : null}
              </div>
            )}
            {current && current.max > 1 && current.key !== 'world' ? (
              <PickCapacity count={count} max={current.max} />
            ) : null}
          </>
        )}
      </div>

      {step !== 'talk' && !previewId ? (
        <footer className="new-game-foot">
          <button
            className="new-next tap-primary"
            type="button"
            disabled={(step === 'view' && count === 0) || (step === 'summary' && !summaryReady)}
            onClick={() => go(step === 'sound' ? 'view' : (PROTOTYPE_STEPS[stepIndex + 1] ?? 'talk'))}
          >
            {count ||
            ((step === 'adjust' || step === 'summary') &&
              (countAdjustChoices(adjust).want || countAdjustChoices(adjust).avoid)) ||
            (step === 'fonts' && (fonts.title || fonts.gameText))
              ? 'Next'
              : 'Skip'}
          </button>
        </footer>
      ) : null}
    </section>
  );
}

function PickCapacity({ count, max }: { count: number; max: number }) {
  return (
    <div className="new-pick-capacity" role="img" aria-label={`${count} of ${max} picked`}>
      {Array.from({ length: max }, (_, index) => (
        <i className={index < count ? 'filled' : ''} aria-hidden="true" key={index} />
      ))}
    </div>
  );
}

function thumbnail(packs: CatalogPack[], matches: (pack: CatalogPack) => boolean): string | null {
  return packs.find((pack) => pack.thumbnailUrl && matches(pack))?.thumbnailUrl ?? null;
}

function validStep(value: string | null): StepKey {
  return STEP_ORDER.includes(value as StepKey) ? (value as StepKey) : 'genre';
}

function stepDefinition(
  step: Exclude<StepKey, 'adjust' | 'summary' | 'fonts' | 'talk'>,
  families: { id: string; label: string }[],
  familyViews: string[] | undefined,
  availableSettings: string[] | undefined,
  cameraImage: (view: string) => string | null,
  worldImage: (settings: string[]) => string | null,
): StepDefinition {
  if (step === 'family') {
    return {
      key: 'family',
      title: 'Art',
      ask: 'What should it look like?',
      hint: 'Pick one',
      max: 1,
      options: families,
    };
  }
  if (step === 'sound') {
    return { key: 'sound', title: 'Sound', ask: 'How should it sound?', hint: 'Pick one', max: 1, options: [] };
  }
  if (step === 'view') {
    const options: Option[] = ['iso', 'topdown', 'follow', 'fps', 'side'].map((id) => ({
      id,
      label: VIEW_LABELS[id] ?? id,
      disabled: familyViews !== undefined && !familyViews.includes(id),
      image: cameraImage(id),
    }));
    return { key: 'view', title: 'Camera', ask: 'How do you see it?', hint: 'Pick one', max: 1, options };
  }
  if (step === 'world') {
    return {
      ...STATIC_STEPS.world,
      hint: undefined,
      max: WORLD_OPTIONS.length,
      options: WORLD_OPTIONS.map(({ settings, ...item }) => ({
        ...item,
        disabled: availableSettings !== undefined && !settings.some((setting) => availableSettings.includes(setting)),
        image: worldImage(settings),
      })),
    };
  }
  return STATIC_STEPS[step];
}

function TalkStep({
  choices,
  fonts,
  familyViews,
  renderedChoice,
  onFinish,
  onSession,
}: {
  choices: NewGameChoices;
  fonts: NonNullable<ScopeChoices['fonts']>;
  familyViews?: string[];
  renderedChoice?: { id: string; packs: string[] };
  onFinish(input: {
    gameId: string;
    sessionId: string;
    scope: AgreedScope;
    attempt: number;
    start: 'now' | 'at_reset';
    retainDraft(): void;
  }): Promise<AdmissionResult>;
  onSession(sessionId: string): void;
}) {
  const rows = (Object.keys(choices) as ChoiceKey[]).flatMap((key) => {
    const choice = choices[key];
    const labels = choiceLabels(key, choice);
    if (choice?.other) labels.push(`“${choice.other}”`);
    return labels.length > 0 ? [{ key, labels }] : [];
  });
  return (
    <>
      <p className="new-ask">Tell the builder about your game</p>
      <p className="new-hint">Talk or type. Press Finish whenever you have said enough.</p>
      <div className="new-summary">
        {rows.length > 0 ? (
          rows.map((row) => (
            <span className="new-summary-row" key={row.key}>
              <b>{row.key === 'family' ? 'Style' : row.key === 'sound' ? 'Sound' : row.key}</b>
              {row.labels.map((label) => (
                <span className="new-chip" key={label}>
                  {label}
                </span>
              ))}
            </span>
          ))
        ) : (
          <span className="new-summary-row muted">
            No picks yet. That is fine: just tell the builder about your game.
          </span>
        )}
      </div>
      <ScopeChat
        gameId="new-draft"
        choices={scopeChoicesFrom(choices, familyViews, Object.keys(fonts).length ? fonts : undefined, renderedChoice)}
        onFinish={onFinish}
        onSession={onSession}
      />
    </>
  );
}
