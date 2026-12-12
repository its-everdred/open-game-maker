import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const page = new JSDOM(readFileSync(`${dist}/index.html`, 'utf8')).window.document;

describe('factory landing page', () => {
  it('presents the approved headline and the creation story', () => {
    expect(page.querySelector('h1')?.textContent).toBe('Game Factory that Supports Humans');
    expect([...page.querySelectorAll('main section[id] h2')].map((heading) => heading.textContent)).toEqual([
      'Create a game',
      'Software factory',
      'Get your hands dirty',
      'Continuous review',
      'Support every device',
      'Play together, live',
    ]);
    expect(page.body.textContent).not.toMatch(/\bpacks\b/i);
    expect(page.body.textContent).toContain('Curated tools.');
  });

  it('versions the immutable logo URL with the shipped file bytes', () => {
    const logo = readFileSync(`${dist}/hero/logo.webp`);
    const version = createHash('sha256').update(logo).digest('hex').slice(0, 10);
    expect(page.querySelector('nav img')?.getAttribute('src')).toBe(`/hero/logo.webp?v=${version}`);
  });

  it('versions each immutable match capture with its shipped file bytes', () => {
    const script = readFileSync(`${dist}/page/factory.js`, 'utf8');
    for (const file of ['blobs-versus-p1.mp4', 'blobs-versus-p1.webp', 'blobs-versus-p2.mp4', 'blobs-versus-p2.webp']) {
      const capture = readFileSync(`${dist}/captures/${file}`);
      const version = createHash('sha256').update(capture).digest('hex').slice(0, 10);
      expect(script).toContain(`/captures/${file}?v=${version}`);
    }
  });

  it('preserves both destinations and marks the unfinished recording', () => {
    expect(page.querySelector('a[href="/setup"]')).not.toBeNull();
    expect(page.querySelector('a[href="/signin"]')).not.toBeNull();
    expect(page.querySelector('.hero')?.textContent).toContain('Invite only. Request access.');
    expect(page.body.textContent).toContain('Mobile editor loop pending');
  });

  it('ends with the logo and the two requested actions', () => {
    const end = page.querySelector('.end')!;
    expect([...end.children].map((child) => child.className)).toEqual(['mark', 'acts']);
    expect([...end.querySelectorAll('a')].map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Try it', '/signin'],
      ['Host it', '/setup'],
    ]);
  });

  it('shows the versus clip as the CPU match it is, never as an online session', () => {
    /* Kevin 2026-11-26: the marketing clip must be truthful; until a two-player recording replaces the clip (core
       #1362), the section's own words and label must not claim one */
    const duo = page.querySelector('#together');
    expect(duo?.querySelector('#duo')?.getAttribute('aria-label')).toMatch(/against the CPU/);
    expect(duo?.textContent).toContain('Footage: a match against the CPU.');
    expect(duo?.textContent).not.toMatch(/online/i);
  });
});
