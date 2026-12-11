import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { gm, tempDir } from './helpers.js';

const style = '<style>body{margin:0;background:#eee}header{height:40px}button{width:70px;height:30px}</style>';
const controls =
  '<header class="new-game-head">Genre</header><div class="new-option-grid"><button aria-pressed="false">Adventure</button><button aria-pressed="false">RPG</button></div>';

function setup(extra = '', appStyle = style) {
  const root = tempDir('gm-parity-app-browser-');
  const write = (path: string, value: string) => {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), value);
  };
  write(
    'apps/web/design-parity/screens.json',
    JSON.stringify({
      screens: {
        'new-game': {
          source: 'design.html',
          route: '/new',
          fixture: 'new-game',
          viewports: ['390x844'],
          implementation: ['apps/web/src/'],
          resources: [],
          parts: {
            header: { design: '.new-game-head', live: '.new-game-head' },
            choices: { design: '.new-option-grid', live: '.new-option-grid' },
          },
        },
      },
    }),
  );
  write('design.html', `${style}${controls}${extra}`);
  write(
    'apps/web/dist/index.html',
    `${appStyle}<script>fetch('/auth/get-session').then(r => r.json()).then(session => { if (session.user.id === 'u1') { document.body.innerHTML = ${JSON.stringify(controls)}; document.querySelectorAll('button').forEach(button => button.onclick = () => button.setAttribute('aria-pressed', 'true')); } });</script>`,
  );
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], {
      cwd: root,
      stdio: 'ignore',
    });
  git('init');
  // dist/ is ignored globally on some hosts; the tiny test app is intentional fixture input.
  git('add', '-f', 'apps/web/dist/index.html');
  git('add', '.');
  git('commit', '-m', 'fixture');
  return root;
}

async function run(root: string) {
  const result = await gm(['design', 'parity', '--app', '--screen', 'new-game', '--out', 'look/parity'], { cwd: root });
  const report = JSON.parse(readFileSync(join(root, 'look/parity/parity.json'), 'utf8'));
  return { result, report };
}

it('captures the app route without a game frame and compares each supported viewport', async () => {
  const root = setup();
  try {
    const { result, report } = await run(root);
    expect(result.code, result.out.join('\n')).toBe(0);
    expect(report).toMatchObject({
      app: true,
      screen: 'new-game',
      route: '/new',
      pass: true,
      errors: [],
      notDesigned: ['844x390'],
      frames: [{ width: 390, height: 844, pass: true, parts: { header: { pass: true }, choices: { pass: true } } }],
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('reports visual differences separately from tool errors', async () => {
  const root = setup('', style.replace('#eee', '#111'));
  try {
    const { result, report } = await run(root);
    expect(result.code).toBe(1);
    expect(report).toMatchObject({ pass: false, errors: [], frames: [{ image: { pass: false } }] });
    expect(result.out.join('\n')).toContain('off design: 390x844');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('reports missing design assets instead of passing the image comparison', async () => {
  const root = setup('<img src="missing.png" alt="">');
  try {
    const { result, report } = await run(root);
    expect(result.code).toBe(1);
    expect(report.pass).toBe(false);
    expect(report.errors.join('\n')).toContain('design resource returned HTTP 404: /missing.png');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('replaces a stale report with a failed report when capture cannot start', async () => {
  const root = setup();
  try {
    const out = join(root, 'look/parity');
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, 'parity.json'), JSON.stringify({ pass: true }));
    rmSync(join(root, 'apps/web/dist/index.html'));
    const { result, report } = await run(root);
    expect(result.code).toBe(1);
    expect(report.pass).toBe(false);
    expect(report.errors.join('\n')).toContain('capture error:');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
