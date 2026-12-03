import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { ResourceSummary } from './ResourceSummary';

afterEach(cleanup);

it('keeps an unavailable reading unknown instead of showing an empty meter', () => {
  render(<ResourceSummary resource="gas" sources={[]} />);
  expect(screen.getByText('Unknown')).toBeVisible();
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
});

it('labels the shared job allowance rather than presenting it as provider usage', () => {
  render(<ResourceSummary resource="gas" sources={[]} jobAllowance={50} />);
  expect(screen.getByText('Shared interim job limit')).toBeVisible();
  expect(screen.getByRole('progressbar', { name: 'Shared interim job allowance (gas)' })).toHaveAttribute(
    'aria-valuenow',
    '50',
  );
});

it('does not present a stale reading as current capacity', () => {
  render(
    <ResourceSummary
      resource="minerals"
      sources={[
        {
          id: 'claude:a',
          label: 'Claude',
          usedPercent: 90,
          resetsAt: null,
          basis: 'reported',
          observedAt: '2026-11-01T00:00:00Z',
          stale: true,
        },
      ]}
    />,
  );
  expect(screen.getByText('Unknown')).toBeVisible();
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
});

it('shows the tightest reported reading and its basis', () => {
  render(
    <ResourceSummary
      resource="minerals"
      sources={[
        {
          id: 'claude:a',
          label: 'Claude',
          usedPercent: 30,
          resetsAt: null,
          basis: 'reported',
          observedAt: null,
          stale: false,
        },
        {
          id: 'codex:b',
          label: 'Codex',
          usedPercent: 75,
          resetsAt: null,
          basis: 'estimate',
          observedAt: null,
          stale: false,
        },
      ]}
    />,
  );
  expect(screen.getByRole('progressbar', { name: 'Minerals remaining' })).toHaveAttribute('aria-valuenow', '25');
  expect(screen.getByText('Codex · estimate')).toBeVisible();
  expect(screen.getByRole('heading', { name: /Minerals.*Estimate/ })).toBeVisible();
});
