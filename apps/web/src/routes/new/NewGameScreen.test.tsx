import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';

import { NewGameScreen } from './NewGameScreen';
import { authClient } from '../../lib/api/auth';

// This screen test does not exercise authentication; ScopeChat otherwise mounts the real session atom.
vi.mock('../../lib/api/session', () => ({ useSession: () => ({ data: null, isPending: false }) }));

const catalog = [
  {
    id: 'isometric-2d',
    label: 'Isometric 2D',
    dimension: '2d',
    fidelity: 'pixel art',
    views: ['iso', 'follow'],
    creationChoice: true,
    coverage: { characters: true, environment: true, props: true, ui: false, sfx: false, music: false },
    packs: [],
    sets: [
      {
        id: 'smallscaleint',
        label: 'SmallScaleInt',
        pickerFamilies: ['pixel-art'],
        vendors: ['smallscaleint'],
        traits: { perspective: 'isometric 2:1', judgment: 'one set' },
        packs: [
          {
            id: 'smallscaleint-knight',
            name: 'Knight',
            thumbnailId: `sha256:${'a'.repeat(64)}`,
            aiGenerated: false,
            compatibleWith: [],
            cameras: ['isometric'],
            settings: ['forest'],
          },
        ],
      },
    ],
  },
];

type CatalogPackFixture = {
  id: string;
  name: string;
  thumbnailId: string | null;
  aiGenerated: boolean;
  cameras?: string[];
  settings?: string[];
};
let catalogResponse: unknown[] = catalog;

/** The catalog plus a 3D look whose cameras come from its packs, not a hardcoded set. */
function withLowPoly(packs: CatalogPackFixture[], views = ['follow', 'fps']) {
  catalogResponse = [
    ...catalog,
    {
      ...catalog[0]!,
      id: 'low-poly-3d',
      label: 'Low poly',
      dimension: '3d',
      views,
      sets: [],
      packs: packs.map((pack) => ({ ...pack, tags: [] })),
    },
  ];
}

async function openLook(tab: string, look: string) {
  renderScreen('/new?step=family');
  fireEvent.click(await screen.findByRole('button', { name: tab }));
  fireEvent.click(screen.getByRole('button', { name: `Select ${look}` }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((input: RequestInfo | URL) => {
      if (String(input).endsWith('/api/catalog/audio-styles')) {
        return Promise.resolve(
          new Response(JSON.stringify({ families: [] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
        );
      }
      if (String(input).includes('/api/catalog/usage?')) return Promise.resolve(Response.json({ count: 0 }));
      if (String(input).endsWith('/api/catalog/packs')) return Promise.resolve(Response.json({ packs: [] }));
      if (String(input).includes('/api/catalog/assets?'))
        return Promise.resolve(
          Response.json({ assets: [], facets: { pack: { 'smallscaleint-knight': 1 } }, nextCursor: null }),
        );
      return Promise.resolve(
        new Response(JSON.stringify(catalogResponse), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    }),
  );
});

afterEach(() => {
  catalogResponse = catalog;
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window.navigator, 'vibrate');
});

async function openCameraStep() {
  renderScreen('/new?step=family');
  fireEvent.click(await screen.findByRole('button', { name: 'Isometric' }));
  fireEvent.click(screen.getByRole('button', { name: 'Select SmallScaleInt' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
}

function renderScreen(entry = '/new?step=genre') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/new" element={<NewGameScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function button(label: string): HTMLButtonElement {
  return screen.getByText(label, { selector: 'button, button *' }).closest('button') as HTMLButtonElement;
}

describe('NewGameScreen', () => {
  it('unsubscribes from the real session atom', () => {
    const atom = authClient.$store.atoms.session;
    const unsubscribe = atom.listen(() => {});
    expect((atom as unknown as { active?: boolean }).active).toBe(true);
    unsubscribe();
  });

  it('releases the session atom between tests', () => {
    expect((authClient.$store.atoms.session as unknown as { active?: boolean }).active).toBeFalsy();
  });

  it('uses the prototype three-part wizard header without extra navigation copy', () => {
    const { container } = renderScreen();

    expect(container.querySelector('.new-game-head > .new-head-back')).toContainElement(
      screen.getByRole('button', { name: 'Back' }),
    );
    expect(container.querySelector('.new-game-head > h1')).toHaveTextContent('Genre');
    expect(container.querySelector('.new-game-head > .new-dots')).toHaveAttribute('aria-label', 'Step 1 of 10');
    expect(screen.queryByText(/Create your game|Game setup|Choose a template/)).toBeNull();
  });

  it('uses the shared blue Glass options for genre choices', () => {
    renderScreen();
    expect(button('Shooter')).toHaveClass('ogm-glass-option', 'ogm-tone-info');
    expect(button('Adventure')).toHaveClass('ogm-glass-option', 'ogm-tone-info');
    expect(button('Shooter').querySelector('svg')).toHaveAttribute('viewBox', '0 0 256 256');
    expect(button('Shooter').querySelectorAll('circle')).toHaveLength(2);
  });

  it('reports an unavailable Adjust catalogue and retries it', async () => {
    let attempts = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        if (String(input).endsWith('/api/catalog/audio-styles'))
          return Promise.resolve(Response.json({ families: [] }));
        if (String(input).includes('/api/catalog/usage?')) return Promise.resolve(Response.json({ count: 0 }));
        if (String(input).endsWith('/api/catalog/packs')) return Promise.resolve(Response.json({ packs: [] }));
        if (String(input).includes('/api/catalog/assets?'))
          return Promise.resolve(
            Response.json({ assets: [], facets: { pack: { 'smallscaleint-knight': 1 } }, nextCursor: null }),
          );
        attempts += 1;
        return Promise.resolve(attempts === 1 ? new Response('', { status: 503 }) : Response.json(catalog));
      }),
    );
    renderScreen('/new?step=adjust');
    expect(await screen.findByRole('alert')).toHaveTextContent('Asset choices are unavailable.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('button', { name: 'SmallScaleInt' })).toBeVisible();
  });

  it('shows the pick limit and rejects a fourth pick', async () => {
    const vibrate = vi.fn();
    Object.defineProperty(window.navigator, 'vibrate', { configurable: true, value: vibrate });
    renderScreen();

    const capacity = screen.getByRole('img', { name: '0 of 3 picked' });
    expect(capacity.querySelectorAll('.filled')).toHaveLength(0);
    expect(screen.getByText('Pick up to 3')).toBeVisible();

    for (const name of ['Shooter', 'Adventure']) fireEvent.click(button(name));
    expect(capacity).toHaveAccessibleName('2 of 3 picked');
    expect(capacity.querySelectorAll('.filled')).toHaveLength(2);

    fireEvent.click(button('Adventure'));
    expect(capacity).toHaveAccessibleName('1 of 3 picked');
    expect(capacity.querySelectorAll('.filled')).toHaveLength(1);

    for (const name of ['Adventure', 'RPG']) fireEvent.click(button(name));
    expect(capacity).toHaveAccessibleName('3 of 3 picked');
    expect(capacity.querySelectorAll('.filled')).toHaveLength(3);
    fireEvent.click(button('Sports'));
    expect(button('Sports')).toHaveAttribute('aria-pressed', 'false');
    for (const name of ['Shooter', 'Adventure', 'RPG']) expect(button(name)).toHaveClass('new-limit-shake');
    expect(screen.queryByText('Unpick one first.')).not.toBeInTheDocument();
    expect(vibrate).toHaveBeenCalledWith(10);
    await waitFor(
      () => {
        for (const name of ['Shooter', 'Adventure', 'RPG']) expect(button(name)).not.toHaveClass('new-limit-shake');
      },
      { timeout: 5_000 },
    );
  });

  it('flips Other into a typed value', () => {
    renderScreen();

    fireEvent.click(button('Other'));
    fireEvent.click(screen.getByRole('button', { name: 'Type it' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Your own genre' }), { target: { value: 'Delivery' } });
    fireEvent.click(button('Add'));
    expect(screen.getByText('“Delivery”')).toBeVisible();
  }, 20_000);

  it('selects from a catalog family detail and proceeds through the prototype steps', async () => {
    renderScreen();

    fireEvent.click(button('Platformer'));
    fireEvent.click(button('Next'));
    fireEvent.click(button('Skip'));

    const family = await screen.findByRole('button', { name: 'Isometric' }, { timeout: 5000 });
    expect(screen.queryByText('SmallScaleInt')).not.toBeInTheDocument();
    fireEvent.click(family);
    expect(screen.getByRole('img', { name: 'SmallScaleInt preview' })).toHaveAttribute(
      'src',
      `/blobs/sha256/${'a'.repeat(64)}`,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Select SmallScaleInt' }));
    fireEvent.click(button('Next'));
    expect(screen.getByRole('heading', { name: 'Camera' })).toBeVisible();
    expect(button('Isometric')).toBeEnabled();
    expect(button('Isometric').querySelector('img')).toHaveAttribute('src', `/blobs/sha256/${'a'.repeat(64)}`);
    expect(button('Top-down')).toBeDisabled();
    expect(button('Third person')).toBeDisabled();
    expect(button('First person')).toBeDisabled();
    expect(button('Side view')).toBeDisabled();
    fireEvent.click(button('Isometric'));
    fireEvent.click(button('Next'));
    expect(button('Fantasy')).toBeEnabled();
    expect(button('Fantasy').querySelector('img')).toHaveAttribute('src', `/blobs/sha256/${'a'.repeat(64)}`);
    expect(button('Sci-fi')).toBeDisabled();
    expect(button('Western')).toBeDisabled();
    fireEvent.click(button('Fantasy'));
    fireEvent.click(button('Next'));
    fireEvent.click(button('Solo'));
    fireEvent.click(button('Next'));

    expect(await screen.findByRole('heading', { name: 'Adjust' })).toBeVisible();
    fireEvent.click(button('Skip'));
    expect(await screen.findByRole('heading', { name: 'Start with' })).toBeVisible();
    await waitFor(() => expect(button('Skip')).toBeEnabled());
    fireEvent.click(button('Skip'));
    expect(await screen.findByRole('heading', { name: 'Fonts' })).toBeVisible();
    fireEvent.click(button('Skip'));
    expect(await screen.findByRole('heading', { name: 'Talk it through' })).toBeVisible();
  });

  it("offers the cameras and settings the look's packs declare", async () => {
    withLowPoly([
      {
        id: 'keep',
        name: 'Keep',
        thumbnailId: null,
        aiGenerated: false,
        cameras: ['isometric', 'side'],
        settings: ['castle'],
      },
    ]);
    await openLook('Low poly', 'Low poly');
    expect(button('Side view')).toBeEnabled();
    expect(button('Top-down')).toBeDisabled();
    fireEvent.click(button('Side view'));
    fireEvent.click(button('Next'));
    expect(button('Fantasy')).toBeEnabled();
    expect(button('Sci-fi')).toBeDisabled();
  });

  it('keeps SmallScaleInt isometric even when its packs name other cameras', async () => {
    // Its sprites are drawn isometric; Kevin: "smallscale only worked with isometric due to sprites".
    const knight = catalog[0]!.sets[0]!.packs[0]!;
    catalogResponse = [
      {
        ...catalog[0]!,
        sets: [{ ...catalog[0]!.sets[0]!, packs: [{ ...knight, cameras: ['isometric', 'side'] }] }],
      },
    ];
    await openCameraStep();
    expect(button('Isometric')).toBeEnabled();
    expect(button('Side view')).toBeDisabled();
  });

  it("falls back to the look's views when its packs declare no cameras", async () => {
    withLowPoly([{ id: 'keep', name: 'Keep', thumbnailId: null, aiGenerated: false }]);
    await openLook('Low poly', 'Low poly');
    expect(button('Third person')).toBeEnabled();
    expect(button('First person')).toBeEnabled();
    expect(button('Isometric')).toBeDisabled();
    fireEvent.click(button('Third person'));
    fireEvent.click(button('Next'));
    expect(button('Sci-fi')).toBeEnabled();
  });

  it('never locks every camera when packs carry an empty camera list', async () => {
    withLowPoly([{ id: 'keep', name: 'Keep', thumbnailId: null, aiGenerated: false, cameras: [] }]);
    await openLook('Low poly', 'Low poly');
    expect(button('Third person')).toBeEnabled();
  });

  it("counts a pack that names no camera toward every camera's worlds", async () => {
    withLowPoly([
      { id: 'keep', name: 'Keep', thumbnailId: null, aiGenerated: false, cameras: ['side'], settings: ['castle'] },
      { id: 'station', name: 'Station', thumbnailId: null, aiGenerated: false, settings: ['sci-fi'] },
    ]);
    await openLook('Low poly', 'Low poly');
    fireEvent.click(button('Side view'));
    fireEvent.click(button('Next'));
    expect(button('Fantasy')).toBeEnabled();
    expect(button('Sci-fi')).toBeEnabled();
    expect(button('Modern')).toBeDisabled();
    fireEvent.click(button('Fantasy'));
    fireEvent.click(button('Sci-fi'));
    expect(button('Fantasy')).toHaveAttribute('aria-pressed', 'true');
    expect(button('Sci-fi')).toHaveAttribute('aria-pressed', 'true');
  });

  it('clears the camera and world when the look changes', async () => {
    withLowPoly([{ id: 'keep', name: 'Keep', thumbnailId: null, aiGenerated: false }], ['iso', 'follow']);
    await openCameraStep();
    fireEvent.click(button('Isometric'));
    fireEvent.click(button('Next'));
    fireEvent.click(button('Fantasy'));
    fireEvent.click(button('Back'));
    fireEvent.click(button('Back'));
    fireEvent.click(await screen.findByRole('button', { name: 'Low poly' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select Low poly' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(button('Isometric')).toHaveAttribute('aria-pressed', 'false');
    expect(button('Skip')).toBeDisabled();
  });

  it('lets a creator change their camera selection', () => {
    renderScreen('/new?step=view');
    expect(button('Skip')).toBeDisabled();
    fireEvent.click(button('Isometric'));
    fireEvent.click(button('Top-down'));
    expect(button('Top-down')).toHaveAttribute('aria-pressed', 'true');
    expect(button('Isometric')).toHaveAttribute('aria-pressed', 'false');
  });

  it('clears settings when the camera changes', () => {
    renderScreen('/new?step=view');
    fireEvent.click(button('Isometric'));
    fireEvent.click(button('Next'));
    fireEvent.click(button('Fantasy'));
    fireEvent.click(button('Back'));
    fireEvent.click(button('Top-down'));
    fireEvent.click(button('Next'));
    expect(button('Fantasy')).toHaveAttribute('aria-pressed', 'false');
  });

  it('leads the Art step with tabletop styles once Tabletop is the genre', async () => {
    const tabletop = {
      ...catalog[0]!,
      id: 'chunky-low-poly',
      label: 'Chunky low poly',
      sets: [],
      packs: [
        {
          id: 'dice',
          name: 'Dice',
          thumbnailId: `sha256:${'b'.repeat(64)}`,
          aiGenerated: false,
          tags: ['use:tabletop'],
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: RequestInfo | URL) =>
        Promise.resolve(
          new Response(
            JSON.stringify(String(input).endsWith('/audio-styles') ? { families: [] } : [...catalog, tabletop]),
            {
              status: 200,
              headers: { 'content-type': 'application/json' },
            },
          ),
        ),
      ),
    );
    const styleOrder = () =>
      [...document.querySelectorAll('[data-style-family]')].map((tile) => tile.getAttribute('data-style-family'));
    renderScreen();

    fireEvent.click(button('Skip'));
    fireEvent.click(button('Skip'));
    await screen.findByRole('button', { name: 'Chunky low poly' }, { timeout: 10_000 });
    expect(styleOrder()).toEqual(['isometric-2d', 'chunky-low-poly']);
    expect(screen.queryByRole('img', { name: 'Suggested for Tabletop' })).toBeNull();

    fireEvent.click(button('Back'));
    fireEvent.click(button('Back'));
    fireEvent.click(button('Tabletop'));
    fireEvent.click(button('Next'));
    fireEvent.click(button('Skip'));
    const badge = await screen.findByRole('img', { name: 'Suggested for Tabletop' }, { timeout: 10_000 });
    expect(badge.closest('[data-style-family]')).toHaveAttribute('data-style-family', 'chunky-low-poly');
    expect(styleOrder()).toEqual(['chunky-low-poly', 'isometric-2d']);
    expect(screen.getAllByRole('img', { name: 'Suggested for Tabletop' })).toHaveLength(1);
  });

  it('replaces an Other style with the selected catalog set', async () => {
    renderScreen('/new?step=family');

    fireEvent.click(await screen.findByRole('button', { name: 'Other' }));
    fireEvent.click(screen.getByRole('button', { name: 'Type it' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Your own style' }), { target: { value: 'Clay' } });
    fireEvent.click(button('Add'));
    expect(screen.getByText('“Clay”')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Isometric' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select SmallScaleInt' }));
    expect(screen.queryByText('“Clay”')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Isometric' }));
    expect(screen.getByRole('button', { name: 'Select SmallScaleInt' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps the games API untouched while the creator talks through scope', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'EventSource',
      class {
        addEventListener() {}
        close() {}
      },
    );
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const path = String(input);
        calls.push(path);
        const body = path.endsWith('/api/v1/game-drafts')
          ? { draftId: 'd_1', jobId: 'draft:d_1', status: 'open' }
          : path.endsWith('/api/v1/game-drafts/d_1')
            ? {
                sessionId: 'd_1',
                chatJobId: 'draft:d_1',
                status: 'agreed',
                scope: {
                  session_id: 'd_1',
                  revision: 1,
                  title: 'Fox island',
                  summary: 'A small island game.',
                  scope: { included: ['island'], excluded: [] },
                  tickets: [{ key: 'game', skills: [], dependsOn: [], acceptanceCriteria: ['Can play.'] }],
                  complexity: 1,
                  open_questions: [],
                  ideas: [],
                },
              }
            : path.endsWith('/api/catalog/style-families')
              ? catalog
              : path.endsWith('/api/catalog/audio-styles')
                ? { families: [] }
                : {};
        return Promise.resolve(
          new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }),
        );
      }),
    );
    renderScreen('/new?step=talk');

    await screen.findByRole('button', { name: 'Finish' });
    expect(calls.some((path) => path.endsWith('/api/v1/game-drafts'))).toBe(true);
    expect(calls.some((path) => path.includes('/api/v1/games'))).toBe(false);
  });

  it('retains the draft before waiting for game provisioning after Finish', async () => {
    const calls: string[] = [];
    let resolveGame!: (response: Response) => void;
    const gameProvisioning = new Promise<Response>((resolve) => {
      resolveGame = resolve;
    });
    vi.stubGlobal(
      'EventSource',
      class {
        addEventListener() {}
        close() {}
      },
    );
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const path = String(input);
        calls.push(path);
        const body = path.endsWith('/api/v1/game-drafts')
          ? { draftId: 'd_1', jobId: 'draft:d_1', status: 'open' }
          : path.endsWith('/api/v1/game-drafts/d_1')
            ? {
                sessionId: 'd_1',
                chatJobId: 'draft:d_1',
                status: 'agreed',
                scope: {
                  session_id: 'd_1',
                  revision: 1,
                  title: 'Fox island',
                  summary: 'A small island game.',
                  scope: { included: ['island'], excluded: [] },
                  tickets: [{ key: 'game', skills: [], dependsOn: [], acceptanceCriteria: ['Can play.'] }],
                  complexity: 1,
                  open_questions: [],
                  ideas: [],
                },
              }
            : path.endsWith('/api/catalog/style-families')
              ? catalog
              : path.endsWith('/api/catalog/audio-styles')
                ? { families: [] }
                : {};
        if (path.endsWith('/api/v1/games')) return gameProvisioning;
        return Promise.resolve(
          new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }),
        );
      }),
    );
    const view = renderScreen('/new?step=talk');

    fireEvent.click(await screen.findByRole('button', { name: 'Finish' }));
    await waitFor(() => expect(calls.some((path) => path.endsWith('/api/v1/games'))).toBe(true));
    view.unmount();

    expect(calls.some((path) => path.endsWith('/api/v1/game-drafts/d_1/abandon'))).toBe(false);
    await act(async () => {
      resolveGame(
        new Response(JSON.stringify({ id: 'g_1' }), { status: 201, headers: { 'content-type': 'application/json' } }),
      );
      await gameProvisioning;
    });
  });

  it('plays an audio style sample and carries the pick into the next step', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const path = String(input);
        if (path.endsWith('/api/catalog/audio-styles')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                families: [
                  {
                    id: 'chiptune',
                    label: 'Chiptune',
                    styles: [
                      {
                        id: 'chiptune-playful',
                        label: 'Chiptune · Playful',
                        style: 'chiptune',
                        mood: 'playful',
                        sampleUrl: '/api/catalog/audio-styles/chiptune-playful/sample',
                      },
                    ],
                  },
                ],
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify(catalog), { status: 200, headers: { 'content-type': 'application/json' } }),
        );
      }),
    );
    renderScreen('/new?step=sound');

    // A single-mood family opens straight into its sample; play then select the direction.
    fireEvent.click(await screen.findByRole('button', { name: 'Chiptune' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play Chiptune · Playful' }));
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Select Chiptune · Playful' }));

    fireEvent.click(button('Next'));
    expect(await screen.findByRole('heading', { name: 'Camera' })).toBeVisible();
  });

  it('skips the sound step when no audio style has a montage', async () => {
    renderScreen('/new?step=sound');
    expect(await screen.findByRole('heading', { name: 'Camera' }, { timeout: 10_000 })).toBeVisible();
  });
});
