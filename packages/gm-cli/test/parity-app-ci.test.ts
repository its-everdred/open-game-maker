import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parse } from 'yaml';

const { jobs } = parse(readFileSync(new URL('../../../.github/workflows/ci.yml', import.meta.url), 'utf8'));

it('runs advisory parity for selected screens even when PR body validation fails', () => {
  const steps: { id?: string; if?: string; run?: string }[] = jobs.pr_body.steps;
  const scope = steps.find((step) => step.id === 'app_parity_scope');
  expect(scope?.if).toContain('!cancelled()');
  // An explicit status check overrides implicit success(). The selector still needs a compiled CLI.
  const compile = steps.find((step) => step.run === 'pnpm --filter @ogm/gm-cli exec tsc -b');
  expect(compile?.id).toBeTruthy();
  expect(scope?.if).toContain(`steps.${compile?.id}.conclusion == 'success'`);

  expect(jobs.app_parity.needs).toBe('pr_body');
  expect(jobs.app_parity.if).toContain('!cancelled()');
  expect(jobs.app_parity.if).toContain("needs.pr_body.outputs.app_parity_screens != ''");
  expect(jobs.app_parity.if).toContain("needs.pr_body.outputs.app_parity_screens != '[]'");
  expect(jobs.required.needs).toContain('pr_body');
  expect(jobs.required.needs).not.toContain('app_parity');
});
