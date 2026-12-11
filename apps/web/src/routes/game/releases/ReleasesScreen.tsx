import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router';

import type { Release } from '@ogm/contracts/browser';

import { getGame } from '../../../features/editor/api';
import { useBuilds, useVersionBranches } from '../versions/api';
import { publishableBuild } from '../versions/rules';
import { PublishDialog } from './PublishDialog';
import { usePublishChecks, useReleases } from './api';
import { RollbackDialog } from './RollbackDialog';
import '../versions/versioning.css';
import './releases.css';

/** How many published builds stay playable: the live one and the one before it (core #1453, Kevin 2026-11-26). */
const KEPT_BUILDS = 2;

export type ReleaseState = 'Live' | 'Kept' | 'History only';

/**
 * Newest first. The live release and the newest earlier release with a different build stay playable; every
 * older release is history only (the Versions design: Live, Kept, History only).
 */
export function releaseStates(history: readonly Release[]): Map<string, ReleaseState> {
  const states = new Map<string, ReleaseState>();
  const kept = new Set<string>();
  for (const release of history) {
    if (states.size === 0) states.set(release.id, 'Live');
    else if (kept.has(release.buildId) || kept.size < KEPT_BUILDS) states.set(release.id, 'Kept');
    else states.set(release.id, 'History only');
    kept.add(release.buildId);
  }
  return states;
}

export function ReleasesScreen() {
  const readOnly = useOutletContext<{ readOnly?: boolean } | undefined>()?.readOnly === true;
  const { gameId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const branches = useVersionBranches(gameId);
  const builds = useBuilds(gameId);
  const releases = useReleases(gameId);
  const checks = usePublishChecks(gameId);
  const game = useQuery({ queryKey: ['game', gameId], queryFn: () => getGame(gameId), enabled: gameId !== '' });
  const [publishingBuildId, setPublishingBuildId] = useState<string>();
  const [rollback, setRollback] = useState<Release>();
  const rows = branches.data ?? [];
  const selectedId = searchParams.get('v');
  const current = rows.find(({ id }) => id === selectedId) ?? rows.find(({ name }) => name === 'main') ?? rows[0];
  const eligibleBuild = current ? publishableBuild(current, builds.data ?? []) : undefined;
  const history = [...(releases.data ?? [])].reverse();
  const published = history[0];
  const states = releaseStates(history);
  const gamePath = `/g/${encodeURIComponent(gameId)}`;
  const returnToGame = () => navigate(current ? `${gamePath}?v=${encodeURIComponent(current.id)}` : gamePath);

  return (
    <section className="versioning-screen release-screen" aria-labelledby="releases-title">
      <header className="versioning-head">
        <button className="back tap-primary" type="button" onClick={returnToGame}>
          Back
        </button>
        <h1 id="releases-title">Releases</h1>
        {current?.name === 'main' ? (
          <button
            className="tap-primary release-publish"
            type="button"
            disabled={readOnly || eligibleBuild === undefined || game.data === undefined}
            onClick={() => setPublishingBuildId(eligibleBuild?.id)}
          >
            Publish
          </button>
        ) : null}
      </header>

      <div className="versioning-body release-body">
        {branches.isPending || builds.isPending || releases.isPending || game.isPending ? (
          <p className="versioning-state">Loading releases…</p>
        ) : null}
        {branches.isError || builds.isError || releases.isError || game.isError ? (
          <p className="versioning-state" role="alert">
            Releases unavailable.{' '}
            <button
              type="button"
              onClick={() =>
                void Promise.all([branches.refetch(), builds.refetch(), releases.refetch(), game.refetch()])
              }
            >
              Try again
            </button>
          </p>
        ) : null}
        {!releases.isPending && !releases.isError && history.length === 0 ? (
          <p className="versioning-state">Nothing published yet.</p>
        ) : null}
        {published ? (
          <section className="published-release" aria-label="Published release">
            <span>Published</span>
            <h2>{published.version}</h2>
            <p>{published.changelog.summary}</p>
          </section>
        ) : null}
        {history.length > 0 ? (
          <div className="release-history" aria-label="Release history">
            {history.map((release) => (
              <article key={release.id} aria-label={`${release.version} release`}>
                <header>
                  <div>
                    <h2>{release.version}</h2>
                    <p>{new Date(release.publishedAt).toLocaleDateString()}</p>
                  </div>
                  <span>{states.get(release.id)}</span>
                </header>
                <p>{release.changelog.summary}</p>
                {release.changelog.items.length > 0 ? (
                  <ul>
                    {release.changelog.items.map((item, index) => (
                      <li key={`${item.kind}:${item.text}:${index}`}>{item.text}</li>
                    ))}
                  </ul>
                ) : null}
                {states.get(release.id) !== 'History only' ? (
                  <div className="release-actions">
                    <button
                      className="tap-primary"
                      type="button"
                      onClick={() => navigate(`${gamePath}?build=${encodeURIComponent(release.buildId)}`)}
                    >
                      Play {release.version}
                    </button>
                    {release.id !== published?.id ? (
                      <button
                        className="tap-secondary"
                        type="button"
                        disabled={readOnly}
                        onClick={() => setRollback(release)}
                      >
                        Roll back to {release.version}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        ) : null}
        {checks.isError ? (
          <p className="versioning-state" role="alert">
            Publish checks unavailable.
          </p>
        ) : null}
        {checks.data && checks.data.length > 0 ? (
          <section aria-label="Publish checks">
            <h2>Publish checks</h2>
            {checks.data.map((record) => (
              <article key={record.id}>
                <p>
                  {record.result} · {record.surface} · {record.gitSha} · {new Date(record.createdAt).toLocaleString()}
                </p>
                <p>Publish: {record.publishResult}</p>
                {record.buildId ? <p>Build {record.buildId}</p> : null}
                {record.artifactSha256 ? <p>Artifact SHA-256: {record.artifactSha256}</p> : null}
                {record.testArtifactSha256 ? <p>Test build SHA-256: {record.testArtifactSha256}</p> : null}
                {record.sizes.length > 0 ? <p>Sizes: {record.sizes.join(', ')}</p> : null}
                <ul>
                  {record.checks.map((check) => (
                    <li key={check.name}>
                      {check.name}: {check.result}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </section>
        ) : null}
      </div>

      {publishingBuildId && game.data ? (
        <PublishDialog
          gameId={gameId}
          buildId={publishingBuildId}
          publicRepo={game.data.repoVisibility === 'public'}
          onPublished={returnToGame}
          onClose={() => setPublishingBuildId(undefined)}
        />
      ) : null}
      {rollback ? (
        <RollbackDialog
          gameId={gameId}
          release={rollback}
          onRolledBack={returnToGame}
          onClose={() => setRollback(undefined)}
        />
      ) : null}
    </section>
  );
}
