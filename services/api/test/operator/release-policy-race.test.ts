import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { schema } from '@ogm/db';
import { eq } from 'drizzle-orm';
import { expect, it } from 'vitest';

import { createPublishJob } from '../../src/operator/publish.js';
import { recordReleaseCheck } from '../../src/releases/release-check-store.js';
import { setReleaseRuntime } from '../../src/releases/routes.js';
import { asUser, INTERNAL_TOKEN, makeApp } from '../helpers.js';
import { ids, insertBuild, now, publish, setup, sha } from '../release-fixtures.js';

const operatorHeaders = { 'x-ogm-internal': INTERNAL_TOKEN, 'content-type': 'application/json' };
const creatorHeaders = { ...asUser(ids.user), 'content-type': 'application/json' };
const releaseCheckPath = (buildId: string) => `/internal/operator/games/${ids.game}/builds/${buildId}/release-check`;

function pauseRightsCheck() {
  const checking = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  return {
    started: checking.promise,
    resume: resume.resolve,
    checkRights: async () => {
      checking.resolve();
      await resume.promise;
      return [];
    },
  };
}

function queueCandidate(
  { deps, source }: Pick<ReturnType<typeof setup>, 'deps' | 'source'>,
  state: 'done' | 'cancelled' | 'failed' = 'done',
) {
  insertBuild(deps, source, { id: ids.build2 });
  const game = deps.db.select().from(schema.games).where(eq(schema.games.id, ids.game)).get()!;
  const jobId = createPublishJob(deps, game, sha);
  deps.db.update(schema.jobs).set({ state }).where(eq(schema.jobs.id, jobId)).run();
  deps.db.update(schema.builds).set({ jobId }).where(eq(schema.builds.id, ids.build2)).run();
  deps.db.update(schema.branches).set({ latestBuildId: ids.build2 }).where(eq(schema.branches.id, ids.main)).run();
  deps.db
    .insert(schema.publishChecks)
    .values({
      id: 'pc_policy_race',
      gameId: ids.game,
      buildId: ids.build2,
      gitSha: sha,
      surface: 'game',
      sizesJson: '[]',
      checksJson: '[]',
      result: 'passed',
      publishResult: 'pending',
      createdAt: now,
    })
    .run();
  recordReleaseCheck(deps, ids.build2, 'pending');
}

it('rechecks listed asset policy if visibility changes during automatic promotion', async () => {
  const { deps, runtime, source } = setup();
  insertBuild(deps, source);
  const { app } = await makeApp(deps);
  const initial = await publish(app);
  expect(initial.status).toBe(201);
  const { id: initialReleaseId } = (await initial.json()) as { id: string };

  queueCandidate({ deps, source });
  writeFileSync(
    join(deps.config.gamesRoot, ids.game, ids.build2, 'assets.lock.json'),
    JSON.stringify({ assets: [{ id: 'restricted-fixture', rights: { redistribution: 'none' } }] }),
  );
  deps.config.artifactReleaseGate = true;
  deps.config.gameReleaseCheck = true;

  const rights = pauseRightsCheck();
  setReleaseRuntime(deps, { ...runtime, checkRights: rights.checkRights });
  const verdict = () =>
    app.request(releaseCheckPath(ids.build2), {
      method: 'POST',
      headers: operatorHeaders,
      body: JSON.stringify({ result: 'passed', designRev: 0 }),
    });
  const inFlight = Promise.resolve(verdict());
  expect(await Promise.race([rights.started, inFlight])).toBeUndefined();
  const listed = await Promise.resolve(
    app.request(`/api/v1/games/${ids.game}`, {
      method: 'PATCH',
      headers: creatorHeaders,
      body: JSON.stringify({ visibility: 'listed' }),
    }),
  ).finally(rights.resume);
  expect(listed.status).toBe(200);
  const pending = await inFlight;
  expect(pending.status).toBe(200);
  expect(await pending.json()).toMatchObject({ publishResult: 'pending' });

  expect(await (await verdict()).json()).toMatchObject({ publishResult: 'failed' });
  const inventory = await app.request('/internal/operator/release-checks', { headers: operatorHeaders });
  expect(await inventory.json()).toMatchObject({ rejected: [{ buildId: ids.build2 }] });
  expect(deps.db.select().from(schema.games).where(eq(schema.games.id, ids.game)).get()?.publishedReleaseId).toBe(
    initialReleaseId,
  );
});

it('keeps source intact if a delayed health failure rules out the in-flight rollback target', async () => {
  const { deps, runtime, source, operations } = setup();
  insertBuild(deps, source);
  insertBuild(deps, source, { id: ids.build2 });
  const { app } = await makeApp(deps);
  const first = await publish(app);
  expect(first.status).toBe(201);
  const { id: failedReleaseId } = (await first.json()) as { id: string };
  expect((await publish(app, ids.build2)).status).toBe(201);
  deps.config.artifactReleaseGate = true;
  deps.config.gameReleaseCheck = true;

  const rights = pauseRightsCheck();
  setReleaseRuntime(deps, { ...runtime, checkRights: rights.checkRights });
  const inFlight = Promise.resolve(
    app.request(`/api/v1/games/${ids.game}/rollback`, {
      method: 'POST',
      headers: creatorHeaders,
      body: JSON.stringify({ releaseId: failedReleaseId }),
    }),
  );
  expect(await Promise.race([rights.started, inFlight])).toBeUndefined();
  const staleFailure = await Promise.resolve(
    app.request(releaseCheckPath(ids.build), {
      method: 'POST',
      headers: operatorHeaders,
      body: JSON.stringify({ result: 'failed', releaseId: failedReleaseId }),
    }),
  ).finally(rights.resume);
  expect(staleFailure.status).toBe(200);
  expect(await staleFailure.json()).toMatchObject({ publishResult: 'failed' });
  const refused = await inFlight;
  expect(refused.status).toBe(409);
  expect(await refused.json()).toEqual({ error: 'release_check_failed' });
  expect(operations.map(({ kind }) => kind)).toEqual(['release', 'release']);
});

it('automatically promotes a repaired private build after the only release was withdrawn', async () => {
  const { deps, source } = setup();
  insertBuild(deps, source);
  const { app } = await makeApp(deps);
  const initial = await publish(app);
  expect(initial.status).toBe(201);
  const { id: failedReleaseId } = (await initial.json()) as { id: string };
  deps.config.artifactReleaseGate = true;
  deps.config.gameReleaseCheck = true;

  const failure = await app.request(releaseCheckPath(ids.build), {
    method: 'POST',
    headers: operatorHeaders,
    body: JSON.stringify({ result: 'failed', releaseId: failedReleaseId }),
  });
  expect(await failure.json()).toMatchObject({ publishResult: 'failed', rolledBack: false });
  const game = () => deps.db.select().from(schema.games).where(eq(schema.games.id, ids.game)).get();
  expect(game()?.publishedReleaseId).toBeNull();

  queueCandidate({ deps, source });
  const repair = await app.request(releaseCheckPath(ids.build2), {
    method: 'POST',
    headers: operatorHeaders,
    body: JSON.stringify({ result: 'passed', designRev: 0 }),
  });
  expect(repair.status).toBe(200);
  const outcome = await repair.json();
  expect(outcome).toMatchObject({ publishResult: 'published', buildId: ids.build2 });
  expect(game()).toMatchObject({ visibility: 'private', publishedReleaseId: outcome.releaseId });
});

it.each(['cancelled', 'failed'] as const)('does not promote a staged build from a %s job', async (state) => {
  const { deps, source, operations } = setup();
  deps.db.update(schema.games).set({ visibility: 'listed' }).where(eq(schema.games.id, ids.game)).run();
  deps.config.artifactReleaseGate = true;
  deps.config.gameReleaseCheck = true;
  queueCandidate({ deps, source }, state);
  const { app } = await makeApp(deps);

  const verdict = await app.request(releaseCheckPath(ids.build2), {
    method: 'POST',
    headers: operatorHeaders,
    body: JSON.stringify({ result: 'passed', designRev: 0 }),
  });
  expect(verdict.status).toBe(200);
  expect(await verdict.json()).toMatchObject({ publishResult: 'skipped' });
  expect(operations).toEqual([]);
  expect(deps.db.select().from(schema.games).where(eq(schema.games.id, ids.game)).get()?.publishedReleaseId).toBeNull();
});
