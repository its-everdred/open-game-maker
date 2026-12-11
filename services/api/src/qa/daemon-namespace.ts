// This process runs inside the QA daemon's private PID, filesystem and network namespaces.
import { spawn, spawnSync } from 'node:child_process';
import { createServer, createConnection } from 'node:net';

process.umask(0o077);
spawnSync('/usr/bin/ip', ['link', 'set', 'lo', 'up']);
const git = (args: string[]) => {
  const result = spawnSync('/usr/bin/git', ['-C', '/work/project', ...args], { stdio: 'ignore' });
  if (result.status !== 0) throw new Error('qa_git_setup_failed');
};
git(['init', '-q', '-b', 'main']);
git(['add', 'README.md']);
git(['-c', 'user.name=QA', '-c', 'user.email=qa@example.test', 'commit', '-q', '-m', 'Initial QA fixture']);

const expression =
  'Aiur.CLI.main(["--i-understand-that-this-will-be-running-without-the-usual-guardrails", "--headless", "/work/config.yaml"])';
const daemon = spawn('/aiur/bin/aiur', ['eval', expression], { stdio: 'inherit' });
const bridge = createServer((outside) => {
  const inside = createConnection({ host: '127.0.0.1', port: 42181 });
  outside.on('error', () => inside.destroy());
  inside.on('error', () => outside.destroy());
  outside.pipe(inside).pipe(outside);
});
bridge.listen('/work/daemon.sock');
daemon.on('exit', (code) => {
  bridge.close();
  process.exit(code ?? 1);
});
process.on('SIGTERM', () => daemon.kill('SIGTERM'));
