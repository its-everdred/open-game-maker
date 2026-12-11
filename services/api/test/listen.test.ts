import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

import { inheritedSockets } from '../src/app/listen.js';

const apiDir = resolve(import.meta.dirname, '..');

describe('inherited API sockets (#2377)', () => {
  it('takes systemd descriptors from 3 up, in unit order, and clears LISTEN_* for child processes', () => {
    const env: NodeJS.ProcessEnv = {
      LISTEN_PID: '42',
      LISTEN_FDS: '2',
      LISTEN_FDNAMES: 'ogm-api.socket:ogm-api.socket',
    };
    expect(inheritedSockets(env, 42)).toEqual([3, 4]);
    expect(env).toEqual({});
  });

  it('ignores descriptors passed to another process', () => {
    const env: NodeJS.ProcessEnv = { LISTEN_PID: '41', LISTEN_FDS: '2' };
    expect(inheritedSockets(env, 42)).toEqual([]);
    expect(env).toEqual({});
    expect(inheritedSockets({}, 42)).toEqual([]);
  });
});

// Plays systemd's part: holds one listening socket that never accepts, and starts and stops API stand-ins on it as
// fd 3 with LISTEN_PID set to the stand-in's own pid (the `exec` keeps the shell's pid, as ogm-run does).
const holder = String.raw`
import os, signal, socket, subprocess, sys
fixture = sys.argv[1]
s = socket.socket()
s.bind(('127.0.0.1', 0))
s.listen(64)
os.dup2(s.fileno(), 3)
port = s.getsockname()[1]
print('port', port, flush=True)
child = None
for line in sys.stdin:
    words = line.split()
    if words[0] == 'start':
        env = dict(os.environ, TAG=words[1], PORT=words[2] if len(words) > 2 else str(port), LISTEN_FDS='1')
        child = subprocess.Popen(['sh', '-c', 'LISTEN_PID=$$ exec node --import tsx "$0"', fixture], env=env, pass_fds=(3,))
    elif words[0] == 'stop':
        child.send_signal(signal.SIGTERM)
        print('stopped', child.wait(), flush=True)
    elif words[0] == 'wait':
        print('exited', child.wait(), flush=True)
`;

const fixture = (listenUrl: string) => `
import { createServer } from 'node:http';
import { inheritedSockets, listen } from ${JSON.stringify(listenUrl)};
const [fd] = inheritedSockets();
const server = createServer((_request, response) => response.end(process.env.TAG + ' ' + (process.env.LISTEN_FDS ?? 'cleared')));
process.once('SIGTERM', () => server.close(() => process.exit(0)));
try {
  await listen(server, { host: '127.0.0.1', port: Number(process.env.PORT), fd });
  console.log('ready');
} catch (error) {
  console.error(error.message);
  process.exit(3);
}
`;

let running: ChildProcessWithoutNullStreams | undefined;
let scratch: string | undefined;
afterEach(() => {
  running?.stdin.end();
  running?.kill('SIGKILL');
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

function startHolder() {
  scratch = mkdtempSync(join(tmpdir(), 'ogm-listen-'));
  const fixturePath = join(scratch, 'stand-in.mjs');
  writeFileSync(fixturePath, fixture(pathToFileURL(join(apiDir, 'src/app/listen.ts')).href));
  const child = spawn('python3', ['-I', '-c', holder, fixturePath], { cwd: apiDir });
  running = child;
  const lines: string[] = [];
  const waiters: (() => void)[] = [];
  createInterface({ input: child.stdout }).on('line', (line) => {
    lines.push(line);
    waiters.splice(0).forEach((wake) => wake());
  });
  let stderr = '';
  child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
  const next = async (prefix: string): Promise<string> => {
    for (;;) {
      const index = lines.findIndex((line) => line.startsWith(prefix));
      if (index >= 0) return lines.splice(index, 1)[0];
      await new Promise<void>((wake) => waiters.push(wake));
    }
  };
  return { send: (line: string) => child.stdin.write(`${line}\n`), next, stderr: () => stderr };
}

function fetchText(port: number): Promise<string> {
  return new Promise((resolve, reject) => {
    get({ host: '127.0.0.1', port, path: '/', agent: false }, (response) => {
      let body = '';
      response.on('data', (chunk: Buffer) => (body += chunk.toString()));
      response.on('end', () => resolve(body));
    }).on('error', reject);
  });
}

describe('API restart behind a held socket (#2377)', () => {
  it('answers a request sent while no API process runs once the next one starts', async () => {
    const host = startHolder();
    const port = Number((await host.next('port')).split(' ')[1]);

    host.send('start old');
    await host.next('ready');
    expect(await fetchText(port)).toBe('old cleared');

    host.send('stop');
    expect(await host.next('stopped')).toBe('stopped 0');
    let settled = false;
    const during = fetchText(port).finally(() => (settled = true));
    await new Promise((wait) => setTimeout(wait, 300));
    expect(settled).toBe(false);

    host.send('start new');
    await host.next('ready');
    expect(await during).toBe('new cleared');
  });

  it('refuses an inherited socket on another port than configured', async () => {
    const host = startHolder();
    const port = Number((await host.next('port')).split(' ')[1]);
    host.send(`start stale ${port === 65535 ? 65534 : port + 1}`);
    host.send('wait');
    expect(await host.next('exited')).toBe('exited 3');
    expect(host.stderr()).toContain(`listens on port ${port}`);
  });
});
