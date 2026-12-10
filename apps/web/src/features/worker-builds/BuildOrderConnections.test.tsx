import { render, waitFor } from '@testing-library/react';
import { useRef } from 'react';
import { expect, it, vi } from 'vitest';
import { parseBuildOrder } from '../../../vendor/aiur-build-order/src/index.js';
import { BuildOrderConnections } from './BuildOrderConnections';

it('connects published dependencies between their rendered cards', async () => {
  const parsed = parseBuildOrder({
    contract: 'aiur.build_order',
    contract_version: 1,
    build_order_id: 'roads',
    title: 'Roads',
    generated_at: '2026-12-01T00:00:00Z',
    sources: { pack: { status: 'known' }, tracker: { status: 'known' }, progress: { status: 'unknown' } },
    progress: { status: 'unknown' },
    epics: [],
    features: [],
    lanes: [],
    gates: [],
    waves: [],
    tickets: [
      { id: '1', title: 'First' },
      { id: '2', title: 'Second' },
    ],
    edges: [{ kind: 'depends_on', from: '2', to: '1', state: 'blocking' }],
    critical_path: { status: 'unknown' },
  });
  if (!parsed.ok) throw new Error(parsed.error.message);
  const order = parsed.document;
  const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const left = this.dataset.ticket === '1' ? 10 : this.dataset.ticket === '2' ? 210 : 0;
    return {
      left,
      right: left + 100,
      top: 20,
      bottom: 60,
      width: 100,
      height: 40,
      x: left,
      y: 20,
      toJSON: () => ({}),
    } as DOMRect;
  });
  function Map() {
    const ref = useRef<HTMLDivElement>(null);
    return (
      <div ref={ref}>
        <table>
          <tbody>
            <tr data-ticket="1">
              <td>First</td>
            </tr>
            <tr data-ticket="2">
              <td>Second</td>
            </tr>
          </tbody>
        </table>
        <BuildOrderConnections mapRef={ref} order={order} markup="test" />
      </div>
    );
  }
  try {
    const { container } = render(<Map />);
    await waitFor(() => expect(container.querySelector('path')?.getAttribute('data-state')).toBe('blocking'));
    expect(container.querySelector('path')?.getAttribute('d')).toBe('M110 20 C160 20 160 20 210 20');
  } finally {
    rect.mockRestore();
  }
});
