import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  CLIPS,
  CLIP_SECONDS,
  cancelFailedDictation,
  dictateOn,
  dictationAttemptHealth,
  endVoiceConversation,
  installFakeMic,
  IPHONE_UA,
  startVoiceFromDictation,
  tallyFrames,
  type VoiceE2eConfig,
} from './qa-voice-e2e.js';
import { disableBackdropFilter } from './qa-play-frame-rate.js';

type Browser = Awaited<ReturnType<(typeof import('@ogm/gm-verify'))['launch']>>;
type StepName = 'executor-text' | 'executor-dictation' | 'executor-two-way';
type Step = { name: StepName; ok: boolean; detail?: string; failure?: string };

/** Runs only against a QA-owned Executor thread. Never grants the QA account owner access. */
export async function executorVoiceE2e(browser: Browser, config: VoiceE2eConfig) {
  mkdirSync(config.out, { recursive: true });
  const clips = Object.fromEntries(
    Object.entries(CLIPS).map(([name, file]) => [
      name,
      readFileSync(new URL(`../qa/voice-e2e/${file}`, import.meta.url)).toString('base64'),
    ]),
  );
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    serviceWorkers: 'block',
    ...(config.browser === 'webkit' ? { isMobile: true, userAgent: IPHONE_UA } : {}),
  });
  const steps: Step[] = [];
  const stills: string[] = [];
  const frames: string[] = [];
  const dictationSockets: string[][] = [];
  const cost = { characters: null, audioSentSeconds: 0, callSeconds: 0 };
  const wait = config.timeoutMs ?? 30_000;
  let started: number | undefined;
  try {
    if (config.browser !== 'webkit')
      await context.grantPermissions(['local-network-access'], { origin: config.origin });
    await context.addCookies([{ ...config.cookie, url: config.origin }]);
    await context.addInitScript(installFakeMic, clips);
    if (config.browser === 'webkit') await context.addInitScript(disableBackdropFilter);
    const page = await context.newPage();
    page.on('websocket', (socket) => {
      if (!socket.url().includes('/ws/voice')) return;
      const dictation = new URL(socket.url()).searchParams.get('mode') === 'dictate' ? ([] as string[]) : undefined;
      if (dictation) dictationSockets.push(dictation);
      socket.on('framereceived', ({ payload }) => {
        if (typeof payload === 'string') {
          frames.push(payload);
          dictation?.push(payload);
        }
      });
    });
    const step = async (name: StepName, run: () => Promise<string>) => {
      try {
        const detail = await run();
        const file = join(config.out, `${name}.png`);
        await page.screenshot({ path: file });
        stills.push(file);
        steps.push({ name, ok: true, detail });
      } catch (error) {
        if (name === 'executor-dictation')
          await cancelFailedDictation(page, page.getByRole('dialog', { name: 'Executor' }));
        steps.push({ name, ok: false, failure: error instanceof Error ? error.message : String(error) });
      }
    };
    const until = async (check: () => Promise<boolean> | boolean) => {
      const deadline = Date.now() + wait;
      do {
        if (await check()) return true;
        await new Promise((resolve) => setTimeout(resolve, 250));
      } while (Date.now() < deadline);
      return false;
    };
    await page.goto(`${config.origin}/all`, { waitUntil: 'load', timeout: 60_000 });
    await page.getByRole('button', { name: 'Open the Executor chat' }).first().click({ timeout: 20_000 });
    const dialog = page.getByRole('dialog', { name: 'Executor' });
    await step('executor-text', async () => {
      const replies = dialog.locator('.build-chat-row.agent');
      const before = await replies.count();
      await dialog.getByRole('textbox').fill('QA voice check: please reply OK.');
      const response = page.waitForResponse(
        (item) => item.url().includes('/me/executor/thread/messages') && item.request().method() === 'POST',
      );
      await dialog.getByRole('button', { name: 'Send' }).click();
      if (!(await response).ok()) throw new Error('Executor text send failed');
      if (!(await until(async () => (await replies.count()) > before)))
        throw new Error('Executor reply did not appear');
      return 'Text sent and reply shown';
    });
    await step('executor-dictation', async () => {
      const before = dictationSockets.length;
      const text = await dictateOn(page, dialog, 'executor-dictation', wait, () => {
        cost.audioSentSeconds += CLIP_SECONDS.dictate;
      });
      if (!dictationAttemptHealth(dictationSockets.slice(before)))
        throw new Error('Dictation socket did not settle cleanly');
      const response = page.waitForResponse(
        (item) => item.url().includes('/me/executor/thread/messages') && item.request().method() === 'POST',
      );
      await dialog.getByRole('button', { name: 'Send' }).click();
      if (!(await response).ok()) throw new Error('Dictated message send failed');
      return text;
    });
    await step('executor-two-way', async () => {
      frames.length = 0;
      started = Date.now();
      await startVoiceFromDictation(dialog);
      if (!(await until(() => hasExecutorVoiceCapability(frames))))
        throw new Error('Voice never reached listening with text capability');
      await page.evaluate(() =>
        (window as unknown as { __ogmFakeMic: { play(name: string): void } }).__ogmFakeMic.play('talk'),
      );
      cost.audioSentSeconds += CLIP_SECONDS.talk;
      if (!(await until(() => tallyFrames(frames).agentAudioFrames > 0)))
        throw new Error('No agent audio frame arrived');
      await endVoiceConversation(dialog);
      cost.callSeconds = (Date.now() - started) / 1000;
      started = undefined;
      return 'Voice reached listening and returned agent audio';
    });
  } finally {
    if (started !== undefined) cost.callSeconds = (Date.now() - started) / 1000;
    await context.close().catch(() => undefined);
  }
  writeFileSync(join(config.out, 'executor-voice-e2e.json'), `${JSON.stringify({ steps, cost, stills }, null, 2)}\n`);
  return { steps, cost, stills };
}

export function hasExecutorVoiceCapability(frames: readonly string[]): boolean {
  return frames.some((raw) => {
    try {
      const frame: unknown = JSON.parse(raw);
      if (!frame || typeof frame !== 'object') return false;
      const value = frame as Record<string, unknown>;
      return (
        value.type === 'state' &&
        value.state === 'listening' &&
        typeof value.capabilities === 'object' &&
        value.capabilities !== null &&
        (value.capabilities as Record<string, unknown>).text === true
      );
    } catch {
      return false;
    }
  });
}

export function executorVoiceStepsPassed(steps: readonly Step[]): boolean {
  const required: StepName[] = ['executor-text', 'executor-dictation', 'executor-two-way'];
  return (
    steps.length === required.length && required.every((name, index) => steps[index]?.name === name && steps[index]?.ok)
  );
}
