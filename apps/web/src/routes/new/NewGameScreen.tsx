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
import { emptyAdjustSelection, countAdjustChoices, authoredAssetChoices } from './adjust-selection';
import { loadAdjustInventory } from './adjust-inventory';
import { emptyAdjustSaveState, saveAdjustSelection } from './adjust-save';
import { FontsStep } from './FontsStep';
import { adjustStyleChoices, styleChoices, useAudioStyles, useCatalog } from './catalog';
import { OptionTile } from './OptionTile';
import { OtherTile } from './OtherTile';
import { StyleStep } from './StyleStep';
import {
  STEP_ORDER,
  STATIC_STEPS,
  choiceLabels,
  scopeChoicesFrom,
  viewsFor,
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
  follow: 'Follow',
  fps: 'First person',
  orbit: 'Orbit',
  fixed: 'Fixed',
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
  const fontProvenance = useRef(new Map<string, boolean>());
  const [adjust, setAdjust] = useState(emptyAdjustSelection);
  const assetProvenance = useRef(new Map<string, boolean>());
  const [adjustLocation, setAdjustLocation] = useState<{ setId?: string; packId?: string }>({});
  const [adjustView, setAdjustView] = useState(initialAdjustView);
  const [previewId, setPreviewId] = useState<string>();
  const [summaryReady, setSummaryReady] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const finishInFlight = useRef<Promise<AdmissionResult> | null>(null);
  const adjustSaveState = useRef(emptyAdjustSaveState());
  const [limitFeedback, setLimitFeedback] = useState(0);
  const [allowAiGeneratedAssets, setAllowAiGeneratedAssets] = useState(true);
  const ensureGame = useCreateGame();
  const catalog = useCatalog();
  const audio = useAudioStyles();
  const families = useMemo(
    () => styleChoices(catalog.data ?? [], allowAiGeneratedAssets),
    [allowAiGeneratedAssets, catalog.data],
  );
  const adjustStyles = useMemo(
    () => adjustStyleChoices(catalog.data ?? [], allowAiGeneratedAssets),
    [allowAiGeneratedAssets, catalog.data],
  );
  const audioFamilies = audio.data ?? [];
  const step = validStep(search.get('step'));
  const stepIndex = step === 'sound' ? 2 : step === 'view' ? 4 : PROTOTYPE_STEPS.indexOf(step);
  const selectedFamily = families.find(({ id }) => id === choices.family?.picks[0]);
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
      gameId = await ensureGame(choices, allowAiGeneratedAssets);
      const inventory = await loadAdjustInventory(adjust, adjustStyles, allowAiGeneratedAssets);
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
    else go(step === 'sound' ? 'family' : step === 'view' ? 'players' : PROTOTYPE_STEPS[stepIndex - 1]!);
  };

  // A Sound step with no carded audio offers no tiles; skip past it rather than show an empty screen.
  useEffect(() => {
    if (step !== 'sound' || audio.isLoading || audioFamilies.length > 0) return;
    go('world');
  }, [audio.isLoading, audioFamilies.length, go, step]);

  const current =
    step === 'talk' || step === 'fonts' || step === 'adjust' || step === 'summary'
      ? undefined
      : stepDefinition(step, families, selectedFamily?.views, choices.genre?.picks);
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
            familyViews={selectedFamily?.views}
            allowAiGeneratedAssets={allowAiGeneratedAssets}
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
              allowAiGenerated={allowAiGeneratedAssets}
              selection={adjust}
              onChange={setAdjust}
              onPreview={(asset) => setPreviewId(asset.id)}
              onAssetProvenance={(asset) => assetProvenance.current.set(asset.id, asset.aiGenerated)}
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
            allowAiGenerated={allowAiGeneratedAssets}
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
            allowAiGenerated={allowAiGeneratedAssets}
            value={fonts}
            onChange={setFonts}
            onFontProvenance={(asset) => fontProvenance.current.set(asset.id, asset.aiGenerated)}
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
                allowAiGenerated={allowAiGeneratedAssets}
                suggestedTags={suggestedTags}
                suggestedBy={suggestedBy}
                onAllowAiGeneratedChange={(allowed) => {
                  setAllowAiGeneratedAssets(allowed);
                  if (allowed) return;
                  setFonts((current) => ({
                    ...(current.title && fontProvenance.current.get(current.title.assetId) === false
                      ? { title: current.title }
                      : {}),
                    ...(current.gameText && fontProvenance.current.get(current.gameText.assetId) === false
                      ? { gameText: current.gameText }
                      : {}),
                  }));
                  const availableAdjust = adjustStyleChoices(catalog.data ?? [], false);
                  const availableSets = new Set(availableAdjust.map(({ id }) => id));
                  const availablePacks = new Set(availableAdjust.flatMap(({ packs }) => packs.map(({ id }) => id)));
                  setAdjust((current) => ({
                    set: Object.fromEntries(Object.entries(current.set).filter(([id]) => availableSets.has(id))),
                    pack: Object.fromEntries(Object.entries(current.pack).filter(([id]) => availablePacks.has(id))),
                    asset: authoredAssetChoices(current.asset, assetProvenance.current),
                  }));
                  setAdjustLocation({});
                  const allowedIds = new Set(styleChoices(catalog.data ?? [], false).map(({ id }) => id));
                  setChoices((currentChoices) => {
                    const family = currentChoices.family;
                    if (!family) return currentChoices;
                    return {
                      ...currentChoices,
                      family: { ...family, picks: family.picks.filter((id) => allowedIds.has(id)) },
                    };
                  });
                }}
                onFull={rejectLimit}
                onOtherChange={(other) =>
                  setChoice('family', { picks: selected?.picks ?? [], ...(other ? { other } : {}) })
                }
                onSelect={(id) => {
                  setChoice('family', { picks: [id] });
                }}
              />
            ) : (
              <div className="new-option-grid" role="group" aria-label={current?.ask}>
                {current?.options.map((item) => (
                  <OptionTile
                    key={item.id}
                    {...item}
                    pressed={selected?.picks.includes(item.id) ?? false}
                    limitFeedback={limitFeedback}
                    onToggle={() => toggle(current.key, item.id, current.max)}
                  />
                ))}
                {current ? (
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
            {current && current.max > 1 ? <PickCapacity count={count} max={current.max} /> : null}
          </>
        )}
      </div>

      {step !== 'talk' && !previewId ? (
        <footer className="new-game-foot">
          <button
            className="new-next tap-primary"
            type="button"
            disabled={step === 'summary' && !summaryReady}
            onClick={() =>
              go(step === 'sound' ? 'world' : step === 'view' ? 'fonts' : (PROTOTYPE_STEPS[stepIndex + 1] ?? 'talk'))
            }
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

function validStep(value: string | null): StepKey {
  return STEP_ORDER.includes(value as StepKey) ? (value as StepKey) : 'genre';
}

function stepDefinition(
  step: Exclude<StepKey, 'adjust' | 'summary' | 'fonts' | 'talk'>,
  families: { id: string; label: string }[],
  familyViews: string[] | undefined,
  genres: string[] | undefined,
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
    const options: Option[] = viewsFor(familyViews ?? ['fixed'], genres ?? []).map((id) => ({
      id,
      label: VIEW_LABELS[id] ?? id,
    }));
    return { key: 'view', title: 'Point of view', ask: 'How do you see it?', hint: 'Pick one', max: 1, options };
  }
  return STATIC_STEPS[step];
}

function TalkStep({
  choices,
  fonts,
  familyViews,
  allowAiGeneratedAssets,
  onFinish,
  onSession,
}: {
  choices: NewGameChoices;
  fonts: NonNullable<ScopeChoices['fonts']>;
  familyViews?: string[];
  allowAiGeneratedAssets: boolean;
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
        choices={scopeChoicesFrom(choices, familyViews, Object.keys(fonts).length ? fonts : undefined)}
        allowAiGeneratedAssets={allowAiGeneratedAssets}
        onFinish={onFinish}
        onSession={onSession}
      />
    </>
  );
}
