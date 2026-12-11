import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { creditsDocumentSchema, DesignDocSchema, gameManifestSchema } from '@ogm/contracts';
import { expect, it } from 'vitest';

import { gm, tempDir } from './helpers.js';

const token = `${Buffer.from(JSON.stringify({ game: 'space-game' })).toString('base64url')}.signature`;

it('builds the changed root source with npm and sends the fork game and branch snapshot to the relay', async () => {
  const dir = tempDir('fork-preview-');
  const upstream = join(dir, 'upstream');
  const fork = join(dir, 'fork-workspace');
  mkdirSync(upstream);
  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', ['-C', cwd, '-c', 'user.name=Test', '-c', 'user.email=test@example.test', ...args], {
      encoding: 'utf8',
    }).trim();
  git(upstream, 'init', '-q', '-b', 'main');
  writeFileSync(join(upstream, 'gm.manifest.json'), '{}');
  writeFileSync(
    join(upstream, 'manifest.json'),
    JSON.stringify({
      id: 'fixture',
      sdk: '^1.0.0',
      title: 'Fixture',
      inputs: { actions: {} },
      presentation: { orientation: 'any', minLogical: { w: 320, h: 180 }, fit: 'responsive' },
      view: 'topdown',
      dimension: '2d',
      capabilities: [],
      palette: { categories: [], items: [] },
      tools: [],
      gizmos: {},
      saves: false,
      controls: [],
      overrides: { aliases: {}, retired: [] },
    }),
  );
  writeFileSync(join(upstream, 'package.json'), JSON.stringify({ scripts: { build: 'node build.cjs' } }));
  writeFileSync(join(upstream, 'package-lock.json'), '{"lockfileVersion":3,"packages":{}}');
  writeFileSync(join(upstream, '.ogm-build.json'), '{"version":1,"packageManager":"npm"}');
  writeFileSync(join(upstream, 'source.txt'), 'upstream');
  writeFileSync(
    join(upstream, 'build.cjs'),
    [
      "const fs = require('node:fs');",
      "const path = require('node:path');",
      "if (process.argv.length !== 2) throw Error('unexpected build flags');",
      'const out = process.env.OGM_BUILD_OUTPUT_DIR;',
      "fs.mkdirSync(path.join(out, 'design'), { recursive: true });",
      "fs.copyFileSync('source.txt', path.join(out, 'index.html'));",
      "fs.writeFileSync(path.join(out, 'manifest.json'), '{}');",
      "fs.writeFileSync(path.join(out, 'design/design.json'), JSON.stringify({schemaVersion:1, globals:{}, entities:{}}));",
      "fs.writeFileSync(path.join(out, 'credits.json'), JSON.stringify({version:1, packs:[]}));",
    ].join('\n'),
  );
  git(upstream, 'add', '.');
  git(upstream, 'commit', '-qm', 'original');
  const upstreamSha = git(upstream, 'rev-parse', 'HEAD');
  execFileSync('git', ['clone', '-q', upstream, fork]);
  git(fork, 'switch', '-qc', 'aiur/42-fork');
  writeFileSync(join(fork, 'source.txt'), 'fork change');
  git(fork, 'commit', '-qam', 'change root source');
  const sha = git(fork, 'rev-parse', 'HEAD');
  mkdirSync(join(fork, '.gm/context'), { recursive: true });
  writeFileSync(join(fork, '.gm/context/preview.json'), JSON.stringify({ token }));
  let sent: { slug: string; ticket: string; sha: string; branch: string } | undefined;
  let archive: Buffer | undefined;
  const relay = setInterval(() => {
    const directory = join(fork, '.gm/preview');
    if (!existsSync(directory)) return;
    const name = readdirSync(directory).find((file) => file.endsWith('.json'));
    if (!name) return;
    sent = JSON.parse(readFileSync(join(directory, name), 'utf8')) as typeof sent;
    archive = readFileSync(join(directory, name.replace(/\.json$/, '.tgz')));
    writeFileSync(
      join(directory, name.replace(/\.json$/, '.response')),
      '{"state":"done","gameId":"g_fork","buildId":"preview-fork"}',
    );
  }, 20);
  try {
    const result = await gm(['preview', '--branch', 'branch-a', '--json'], {
      cwd: fork,
      env: { PATH: `${dirname(realpathSync(process.execPath))}:${process.env.PATH ?? ''}`, HOME: dir },
    });
    expect(result.code, result.err.join('\n')).toBe(0);
    expect(sent).toMatchObject({ slug: 'space-game', ticket: '42', sha, branch: 'branch-a' });
    const tar = join(dir, 'preview.tgz');
    writeFileSync(tar, archive!);
    expect(execFileSync('tar', ['-xOzf', tar, './index.html'], { encoding: 'utf8' })).toBe('fork change');
    const archived = (file: string) =>
      JSON.parse(execFileSync('tar', ['-xOzf', tar, `./${file}`], { encoding: 'utf8' })) as unknown;
    expect(gameManifestSchema.safeParse(archived('manifest.json')).success).toBe(true);
    expect(DesignDocSchema.safeParse(archived('design/design.json')).success).toBe(true);
    expect(creditsDocumentSchema.safeParse(archived('credits.json')).success).toBe(true);
    expect(git(upstream, 'rev-parse', 'HEAD')).toBe(upstreamSha);
    expect(readFileSync(join(upstream, 'source.txt'), 'utf8')).toBe('upstream');
  } finally {
    clearInterval(relay);
    rmSync(dir, { recursive: true, force: true });
  }
});

it('uses the scoped game identity when recording review changes from a root workspace', async () => {
  const root = tempDir('fork-review-changed-');
  execFileSync('git', ['-C', root, 'init', '-q']);
  writeFileSync(join(root, 'gm.manifest.json'), '{}');
  mkdirSync(join(root, '.gm/context'), { recursive: true });
  writeFileSync(join(root, '.gm/context/preview.json'), JSON.stringify({ token }));
  let slug = '';
  const relay = setInterval(() => {
    const directory = join(root, '.gm/preview');
    if (!existsSync(directory)) return;
    const name = readdirSync(directory).find((file) => file.endsWith('.json'));
    if (!name) return;
    slug = (JSON.parse(readFileSync(join(directory, name), 'utf8')) as { slug: string }).slug;
    writeFileSync(join(directory, name.replace(/\.json$/, '.response')), '{"state":"done"}');
  }, 20);
  try {
    const result = await gm(['review', 'changed', '42', '11111111-1111-1111-1111-111111111111', 'a'.repeat(40), '7'], {
      cwd: root,
    });
    expect(result.code, result.err.join('\n')).toBe(0);
    expect(slug).toBe('space-game');
  } finally {
    clearInterval(relay);
    rmSync(root, { recursive: true, force: true });
  }
});
