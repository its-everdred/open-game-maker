import { appendFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import console from 'node:console';
import process from 'node:process';

const run = (filter, pattern) =>
  spawnSync('pnpm', ['exec', 'playwright', 'test', filter, pattern], { stdio: 'inherit' });

const quarantine = 'desktop .*browses three real game tiles.*@quarantine|phone .*build composer.*@quarantine';
const blocking = run('--grep-invert', quarantine);
const quarantined = run('--grep', quarantine);
const outcome = quarantined.status === 0 ? 'passed' : `failed (exit ${quarantined.status ?? 'unavailable'})`;
const summary = `### Quarantined browser tests\n\nBuild composer voice controls; games keyboard navigation: ${outcome}. Follow-up: #1642.\n`;
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
process.exitCode = blocking.status ?? 1;
