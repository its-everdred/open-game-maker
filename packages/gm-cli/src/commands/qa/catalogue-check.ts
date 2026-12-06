import { homedir } from 'node:os';
import { join } from 'node:path';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { EXIT, UsageError, type GmCommand } from '../../command.js';
import {
  catalogueAudioMedia,
  catalogueAudioTiles,
  catalogueBrowserInterrupted,
  catalogueDeploymentSha,
  catalogueIdentity,
  cataloguePageProblem,
  requireCatalogueDeployment,
  requireCatalogueIdentity,
  sampleCatalogueAudio,
} from '../../qa-catalogue-check.js';
import { matchesConfiguredOrigin } from '../../qa-games-cache.js';
import { readEnvFile } from '../publish/index.js';

const kinds = [
  ['Sprites', 'sprite'],
  ['Models', 'model'],
  ['Animations', 'animation'],
  ['Maps', 'map'],
  ['Effects', 'effect'],
  ['Music', 'music'],
  ['SFX', 'sfx'],
  ['Voices', 'voice'],
  ['UI', 'ui-kit'],
] as const;

class AuditIncomplete extends Error {}

export const command: GmCommand = {
  name: 'qa catalogue-check',
  summary: 'check catalogue tabs and audio playback with the QA account',
  usage: '[--app <app origin>]',
  flags: { app: { type: 'string', help: 'the configured app origin (default: OGM_APP_ORIGIN)' } },
  async run(ctx, args, flags) {
    if (args.length) throw new UsageError('unexpected argument', 'gm help qa catalogue-check');
    const envDir = ctx.env?.OGM_ENV_DIR || join(ctx.home ?? homedir(), '.config', 'ogm', 'env');
    const api = readEnvFile(join(envDir, 'api.env'));
    const app = (typeof flags.app === 'string' ? flags.app : (api.OGM_APP_ORIGIN ?? '')).replace(/\/$/u, '');
    if (!matchesConfiguredOrigin(app, api.OGM_APP_ORIGIN))
      throw new UsageError('--app must match OGM_APP_ORIGIN in api.env', 'gm help qa catalogue-check');
    const qa = readEnvFile(join(envDir, 'qa.env'));
    if (!qa.OGM_QA_SESSION_COOKIE_NAME || !qa.OGM_QA_SESSION_COOKIE) {
      ctx.err('qa catalogue-check: QA session missing');
      return EXIT.timeout;
    }
    let deployment: string;
    let catalogue: Awaited<ReturnType<typeof catalogueIdentity>>;
    const cookie = `${qa.OGM_QA_SESSION_COOKIE_NAME}=${qa.OGM_QA_SESSION_COOKIE}`;
    try {
      [deployment, catalogue] = await Promise.all([catalogueDeploymentSha(app), catalogueIdentity(app, cookie)]);
    } catch {
      ctx.err('qa catalogue-check: deployment identity unavailable');
      return EXIT.timeout;
    }
    const requireSameDeployment = async () => {
      try {
        await Promise.all([
          requireCatalogueDeployment(app, deployment),
          requireCatalogueIdentity(app, cookie, catalogue),
        ]);
      } catch {
        throw new AuditIncomplete('deployment changed or its identity is unavailable');
      }
    };
    const browser = await import('@ogm/gm-verify').then((verify) => verify.launchWebkit()).catch(() => undefined);
    if (!browser) {
      ctx.err('qa catalogue-check: browser could not start');
      return EXIT.timeout;
    }
    const failures: string[] = [];
    const snapshotPath = join(
      ctx.env?.OGM_QA_ROOT || join(ctx.home ?? homedir(), '.local/state/ogm/qa'),
      'catalogue',
      'audio-snapshot.json',
    );
    let previous: Record<string, Record<string, string>> = {};
    try {
      previous = JSON.parse(await readFile(snapshotPath, 'utf8')) as typeof previous;
    } catch {
      /* No completed baseline yet. */
    }
    const snapshot: typeof previous = {};
    try {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      });
      await context.addCookies([{ name: qa.OGM_QA_SESSION_COOKIE_NAME, value: qa.OGM_QA_SESSION_COOKIE, url: app }]);
      const page = await context.newPage();
      let pageCrashed = false;
      page.on('crash', () => {
        pageCrashed = true;
      });
      const media = new Map<string, string>();
      page.on('response', (response) => {
        const path = new URL(response.url()).pathname;
        if (path.includes('/media/')) media.set(path, String(response.status()));
      });
      page.on('requestfailed', (request) => {
        const path = new URL(request.url()).pathname;
        if (path.includes('/media/')) media.set(path, `failed (${request.failure()?.errorText ?? 'unknown'})`);
      });
      for (const [kind, filter] of kinds) {
        await requireSameDeployment();
        ctx.out(`${kind}: loading`);
        const failuresBeforeKind = failures.length;
        let stage = 'opening the catalogue';
        try {
          await page.goto(`${app}/all/catalogue`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
          stage = 'selecting the tab';
          const tab = page.getByRole('button', { name: kind, exact: true });
          await tab.waitFor({ state: 'attached', timeout: 60_000 });
          await tab.evaluate((element) => element.scrollIntoView({ block: 'nearest', inline: 'center' }));
          const [response] = await Promise.all([
            page.waitForResponse(
              (response) => {
                const url = new URL(response.url());
                return (
                  url.origin === new URL(app).origin &&
                  url.pathname === '/api/catalog/assets' &&
                  url.searchParams.get('kind') === filter
                );
              },
              { timeout: 60_000 },
            ),
            tab.click({ timeout: 60_000 }),
          ]);
          if (!response.ok()) {
            if ([401, 403, 429].includes(response.status()) || response.status() >= 500)
              throw new AuditIncomplete(`catalogue request returned ${response.status()}`);
            throw new Error(`catalogue request returned ${response.status()}`);
          }
          const body: unknown = await response.json();
          const problem = cataloguePageProblem(body, filter);
          if (problem) throw new Error(problem);
          stage = 'waiting for a tile';
          const tile = page.locator('.catalogue-grid button').first();
          await tile.waitFor({ state: 'visible', timeout: 60_000 });
          const firstTitle = (body as { assets: { title: string }[] }).assets[0]!.title;
          if ((await tile.locator('.catalogue-name').innerText()) !== firstTitle)
            throw new Error('the visible tile does not match the filtered response');
          if (['Music', 'SFX', 'Voices'].includes(kind)) {
            stage = 'enumerating audio pages';
            let pageNumber = 1;
            const allTiles = await catalogueAudioTiles(body, filter, async (cursor) => {
              ctx.out(`${kind}: loading page ${++pageNumber}`);
              if (pageNumber % 10 === 0) await requireSameDeployment();
              const params = new URLSearchParams({ use: 'all', limit: '100', kind: filter, cursor });
              const next = await context.request.get(`${app}/api/catalog/assets?${params}`, { timeout: 60_000 });
              if (!next.ok()) {
                if ([401, 403, 429].includes(next.status()) || next.status() >= 500)
                  throw new AuditIncomplete(`catalogue request returned ${next.status()}`);
                throw new Error(`catalogue request returned ${next.status()}`);
              }
              return next.json() as Promise<unknown>;
            });
            snapshot[filter] = Object.fromEntries(allTiles.map((audio) => [audio.id, audio.fingerprint ?? '']));
            const tiles = sampleCatalogueAudio(allTiles, previous?.[filter]);
            // Every detail screen asks for the same alternatives page. Reuse the verified
            // production response so a large audit does not repeat that expensive query per tile.
            const isListing = (url: URL) =>
              url.origin === new URL(app).origin && url.pathname === '/api/catalog/assets';
            await page.route(isListing, async (route) => {
              const url = new URL(route.request().url());
              if (
                url.origin === new URL(app).origin &&
                url.searchParams.get('kind') === filter &&
                !url.searchParams.has('cursor')
              )
                await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
              else await route.continue();
            });
            try {
              for (const [position, audio] of tiles.entries()) {
                if (position % 100 === 0) await requireSameDeployment();
                ctx.out(`${kind}: checking ${position + 1} of ${tiles.length}`);
                try {
                  stage = `opening audio ${position + 1} of ${tiles.length}`;
                  const encoded = encodeURIComponent(audio.id);
                  const [detail] = await Promise.all([
                    page.waitForResponse(
                      (response) => {
                        const url = new URL(response.url());
                        return url.origin === new URL(app).origin && url.pathname === `/api/catalog/assets/${encoded}`;
                      },
                      { timeout: 60_000 },
                    ),
                    position === 0
                      ? tile.click()
                      : page.goto(`${app}/all/catalogue/asset/${encoded}`, { timeout: 60_000 }),
                  ]);
                  if (!detail.ok()) {
                    if ([401, 403, 429].includes(detail.status()) || detail.status() >= 500) {
                      const body: unknown = await detail.json().catch(() => undefined);
                      const code =
                        body && typeof body === 'object' && 'error' in body && body.error === 'catalog_unavailable'
                          ? 'catalogue index unavailable'
                          : 'cause not reported by API';
                      throw new AuditIncomplete(`asset request for ${audio.id} returned ${detail.status()}: ${code}`);
                    }
                    throw new Error(`asset request returned ${detail.status()}`);
                  }
                  const asset: unknown = await detail.json();
                  if (!asset || typeof asset !== 'object' || !('id' in asset) || asset.id !== audio.id)
                    throw new Error('asset detail does not match the selected tile');
                  stage = `loading audio ${position + 1} of ${tiles.length}`;
                  await page
                    .locator('.ogm-audio-track strong')
                    .first()
                    .filter({ hasText: audio.title })
                    .waitFor({ timeout: 60_000 });
                  const play = page.getByRole('button', { name: 'Play', exact: true });
                  await play.waitFor({ state: 'visible', timeout: 60_000 });
                  // Play stays disabled until the track is fetched and decoded; a fresh page load is still decoding here.
                  const enabled = await page
                    .getByRole('button', { name: 'Play', exact: true, disabled: false })
                    .waitFor({ timeout: 60_000 })
                    .then(
                      () => true,
                      () => false,
                    );
                  if (!enabled)
                    throw new Error(`Play is disabled for ${audio.id}: ${catalogueAudioMedia(media, audio.id)}`);
                  stage = `starting audio ${position + 1} of ${tiles.length}`;
                  await play.click({ timeout: 60_000 });
                  await page.getByRole('button', { name: 'Pause', exact: true }).waitFor({ timeout: 60_000 });
                  await page.waitForFunction(
                    () => {
                      const scrub = document.querySelector<HTMLInputElement>('.ogm-audio-track input[type="range"]');
                      return scrub !== null && Number(scrub.value) > 0;
                    },
                    undefined,
                    { timeout: 10_000 },
                  );
                } catch (error) {
                  if (error instanceof AuditIncomplete) throw error;
                  if (pageCrashed || catalogueBrowserInterrupted(error, page.isClosed(), browser.isConnected()))
                    throw new AuditIncomplete('browser interrupted');
                  failures.push(`${kind}: ${audio.id}`);
                  const detail =
                    error instanceof Error ? error.message.replace(/https?:\/\/[^\s)]+/g, '<app>') : 'unknown error';
                  ctx.err(`${kind}: ${stage} failed: ${detail.split('\n').slice(0, 5).join(' ').slice(0, 500)}`);
                }
              }
            } finally {
              await page.unroute(isListing);
            }
          }
          ctx.out(`${kind}: ${failures.length === failuresBeforeKind ? 'ok' : 'completed with failures'}`);
        } catch (error) {
          if (error instanceof AuditIncomplete) throw error;
          if (pageCrashed || catalogueBrowserInterrupted(error, page.isClosed(), browser.isConnected()))
            throw new AuditIncomplete('browser interrupted');
          failures.push(kind);
          const detail =
            error instanceof Error ? error.message.replace(/https?:\/\/[^\s)]+/g, '<app>') : 'unknown error';
          ctx.err(`${kind}: ${stage} failed: ${detail.split('\n').slice(0, 5).join(' ').slice(0, 500)}`);
        }
      }
      await requireSameDeployment();
      ctx.out(`audited web ${deployment}; API ${catalogue.version}; catalogue ${catalogue.generation}`);
      await context.close();
    } catch (error) {
      if (error instanceof AuditIncomplete) {
        ctx.err(`qa catalogue-check: ${error.message}; retry required`);
        return EXIT.timeout;
      }
      ctx.err('qa catalogue-check: audit infrastructure failed; retry required');
      return EXIT.timeout;
    } finally {
      await browser.close().catch(() => undefined);
    }
    if (failures.length) return EXIT.failed;
    await mkdir(join(snapshotPath, '..'), { recursive: true });
    const temporary = `${snapshotPath}.${process.pid}.tmp`;
    await writeFile(temporary, JSON.stringify(snapshot), { mode: 0o600 });
    await rename(temporary, snapshotPath);
    return EXIT.ok;
  },
};
