// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';

const readProject = (file: string) =>
  readFileSync(resolve(process.cwd(), '../../docs/design/ux-canvas/project', file), 'utf8');

afterEach(() => {
  vi.unstubAllGlobals();
  document.head.replaceChildren();
  document.body.replaceChildren();
});

function openArtboard(name: string, start?: string) {
  const source = new DOMParser().parseFromString(readProject(`${name}.dc.html`), 'text/html');
  if (start) {
    const script = source.querySelector('[data-props]')!;
    const props = JSON.parse(script.getAttribute('data-props')!);
    props.start.default = start;
    script.setAttribute('data-props', JSON.stringify(props));
  }
  document.body.innerHTML = source.body.innerHTML;
  vi.stubGlobal(
    'XMLHttpRequest',
    class {
      file = '';
      responseText = '';
      open(_method: string, file: string) {
        this.file = file;
      }
      send() {
        this.responseText = readProject(this.file);
      }
    },
  );
  window.eval(readProject('support.js'));
  return document;
}

test('the phone build order has a scrollable activity body', () => {
  const document = openArtboard('ActivityBuildOrder');
  const body = document.querySelector('.ac-body')!;
  expect(body.textContent).toContain('Merchant stall');
  expect(window.getComputedStyle(body).overflowY).toBe('auto');
});

test('desktop Activity shows the selected ticket and returns focus on Escape', async () => {
  const document = openArtboard('ActivityListDesktop');
  const ticket = [...document.querySelectorAll<HTMLAnchorElement>('.lrow')].find((row) =>
    row.textContent.includes('Warmer torches'),
  )!;
  ticket.focus();
  ticket.click();
  await Promise.resolve();

  const modal = document.querySelector('[role="dialog"]')!;
  expect(modal.getAttribute('aria-label')).toBe('Warmer torches');
  expect(modal.textContent).toContain('Rendering two looks');
  expect(modal.textContent).not.toContain('forest roads');
  expect(document.querySelector('.ac-body')!.hasAttribute('inert')).toBe(true);
  const close = modal.querySelector('[aria-label="Close"]')!;
  expect(document.activeElement).toBe(close);

  const voice = modal.querySelector<HTMLButtonElement>('[aria-label="Voice"]')!;
  voice.focus();
  voice.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Pause agent');

  document.activeElement!.dispatchEvent(
    new window.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }),
  );
  expect(document.activeElement).toBe(voice);

  voice.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await Promise.resolve();
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(document.activeElement?.textContent).toContain('Warmer torches');
});

test('the desktop critical path opens its own ticket', () => {
  const document = openArtboard('ActivityBuildOrderDesktop');
  const first = document.querySelector<HTMLAnchorElement>('.bo-foot .chain a')!;
  first.click();
  expect(document.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('Hero base bodies');
});

test('changing tickets through a dependency clears the previous ticket draft', () => {
  const document = openArtboard('ActivityBoardDesktop');
  const message = () => document.querySelector<HTMLInputElement>('.tkm input[aria-label="Message"]')!;
  message().value = 'Draft for Forest road';
  message().dispatchEvent(new window.Event('change'));
  expect(message().value).toBe('Draft for Forest road');

  document.querySelector<HTMLAnchorElement>('.tkm-side .minirow')!.click();
  expect(document.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('Roadside camp');
  expect(message().value).toBe('');
});

test('alphabetical asset sort orders cards across packs', () => {
  const document = openArtboard('AssetBrowser', 'visual/pixel/ssi/characters');
  const names = () => [...document.querySelectorAll('.ab-asset .nm')].map((item) => item.textContent);
  document.querySelector<HTMLButtonElement>('[aria-label="Sort: pack order"]')!.click();
  expect(names()).toEqual(['Knight', 'Knight', 'Player', 'Shaman', 'Spearman']);
  document.querySelector<HTMLButtonElement>('[aria-label="Sort: A to Z"]')!.click();
  expect(names()).toEqual(['Spearman', 'Shaman', 'Player', 'Knight', 'Knight']);
});

test('the live transcript can grow beyond the composer import height', () => {
  const document = openArtboard('VoiceLive');
  const composer = document.querySelector('.cwrap')!;
  expect(composer.querySelector('.ctext')).not.toBeNull();
  expect(composer.parentElement!.style.minHeight).toBe('52px');
  expect(composer.parentElement!.style.height).toBe('');
});

test('only available composer actions are exposed', () => {
  const document = openArtboard('ChatComposer');
  const hidden = (label: string) => document.querySelector(`[aria-label="${label}"]`)?.getAttribute('aria-hidden');
  expect(hidden('Talk live')).toBe('true');
  expect(hidden('Send')).toBe('true');
  document.querySelector<HTMLButtonElement>('[aria-label="Voice"]')!.click();
  expect(hidden('Talk live')).toBe('false');
  expect(hidden('Send')).toBe('false');
  document.querySelector<HTMLButtonElement>('[aria-label="Talk live"]')!.click();
  expect(hidden('Send')).toBe('true');
});

test.each(['EditMenu', 'PauseMenu'])('%s opens the matching review and conversation', (name) => {
  const source = new DOMParser().parseFromString(readProject(`${name}.dc.html`), 'text/html');
  const destination = (ticket: string) =>
    [...source.querySelectorAll('a')].find((link) => link.textContent.includes(ticket))?.getAttribute('href');
  expect(destination('Dusk and torch')).toBe('Review.dc.html');
  expect(destination('Warmer torches')).toBe('AgentChat.dc.html');
});

test('theme option labels point to their own inputs', () => {
  const document = openArtboard('ThemeOptions');
  const labels = [...document.querySelectorAll<HTMLLabelElement>('.ogm-glass-field label')];
  expect(labels).toHaveLength(10);
  for (const label of labels) expect(label.control).toBe(label.nextElementSibling);
});
