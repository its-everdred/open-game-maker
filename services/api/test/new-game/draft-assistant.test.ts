import { describe, expect, it, vi } from 'vitest';

import {
  createDraftScopeAssistant,
  createDraftScopeTicket,
  DraftScopeNotDispatched,
} from '../../src/new-game/draft-assistant.js';
import { makeDeps } from '../helpers.js';

describe('draft scope assistant ticket', () => {
  it('marks an unavailable daemon as definitely not dispatched', async () => {
    const deps = makeDeps();
    const assistant = createDraftScopeAssistant({
      db: deps.db,
      repo: 'owner/instance',
      clientForSlug: async () => null,
      issues: {
        create: vi.fn(),
        ensureLabel: vi.fn(),
        findByMarkers: vi.fn(),
        close: vi.fn(),
        setStateLabel: vi.fn(),
        labels: vi.fn(),
      },
    });
    await expect(
      assistant.create({
        draftId: 'd_unavailable',
        hardCapMicroUsd: 1_000_000,
        choices: {
          genre: 'platformer',
          vibe: 'cozy',
          family: 'chunky-low-poly',
          world: 'island',
          players: 'single',
          pov: 'isometric',
        },
      }),
    ).rejects.toBeInstanceOf(DraftScopeNotDispatched);
  });
  it('does not dispatch when the spend cap cannot be verified', async () => {
    const close = vi.fn().mockResolvedValue(undefined);
    const enqueueTodo = vi.fn();
    await expect(
      createDraftScopeTicket({
        repo: 'owner/instance',
        draftId: 'd_uncapped',
        hardCapMicroUsd: 1_000_000,
        choices: {
          genre: 'platformer',
          vibe: 'cozy',
          family: 'chunky-low-poly',
          world: 'island',
          players: 'single',
          pov: 'isometric',
        },
        issues: {
          create: vi.fn().mockResolvedValue({ number: 45, url: '' }),
          ensureLabel: vi.fn(),
          findByMarkers: vi.fn().mockResolvedValue(null),
          close,
        },
        aiur: {
          enqueueTodo,
          setSpendCap: vi.fn().mockResolvedValue({ state: 'budget_exhausted', cap_amount: '1.000000' }),
        },
      }),
    ).rejects.toThrow('draft_scope_cap_unavailable');
    expect(enqueueTodo).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledWith('owner/instance', 45);
  });
  it('creates a scope-only shared ticket without game repository or commit work', async () => {
    const create = vi.fn().mockResolvedValue({ number: 42, url: 'https://example.test/issues/42' });
    const ensureLabel = vi.fn().mockResolvedValue(undefined);
    const findByMarkers = vi.fn().mockResolvedValue(null);
    const close = vi.fn().mockResolvedValue(undefined);
    const enqueueTodo = vi.fn().mockResolvedValue(undefined);
    const setSpendCap = vi.fn().mockResolvedValue({ state: 'active', cap_amount: '1.000000' });
    const beforeDispatch = vi.fn();

    const result = await createDraftScopeTicket({
      repo: 'owner/instance',
      draftId: 'd_draft-1',
      hardCapMicroUsd: 1_000_000,
      beforeDispatch,
      choices: {
        genre: 'platformer',
        vibe: 'cozy',
        family: 'chunky-low-poly',
        world: 'island',
        players: 'single',
        pov: 'isometric',
      },
      issues: { create, ensureLabel, findByMarkers, close },
      aiur: { enqueueTodo, setSpendCap },
    });

    expect(result).toEqual({ repo: 'owner/instance', ticket: '42' });
    expect(create).toHaveBeenCalledWith(
      'owner/instance',
      expect.objectContaining({
        labels: ['complexity:1', 'feature:gm-d_draft-1'],
        body: expect.stringContaining('Do not create or modify files, branches, commits, or pull requests.'),
      }),
    );
    expect(ensureLabel).toHaveBeenCalledWith(
      'owner/instance',
      'feature:gm-d_draft-1',
      '0e8a16',
      'Temporary scope session',
    );
    expect(enqueueTodo).toHaveBeenCalledWith(['42']);
    expect(setSpendCap).toHaveBeenCalledWith('42', '1.000000');
    expect(setSpendCap.mock.invocationCallOrder[0]).toBeLessThan(enqueueTodo.mock.invocationCallOrder[0]!);
    expect(beforeDispatch.mock.invocationCallOrder[0]).toBeLessThan(enqueueTodo.mock.invocationCallOrder[0]!);
  });

  it('reuses an issue and relies on Aiur to hold dispatch while usage is unavailable', async () => {
    const create = vi.fn();
    const enqueueTodo = vi.fn().mockResolvedValue(undefined);
    const setSpendCap = vi.fn().mockResolvedValue({ state: 'unavailable', cap_amount: '1.000000' });

    const result = await createDraftScopeTicket({
      repo: 'owner/instance',
      draftId: 'd_draft-2',
      hardCapMicroUsd: 1_000_000,
      choices: {
        genre: 'platformer',
        vibe: 'cozy',
        family: 'chunky-low-poly',
        world: 'island',
        players: 'single',
        pov: 'isometric',
      },
      issues: {
        create,
        ensureLabel: vi.fn().mockResolvedValue(undefined),
        findByMarkers: vi.fn().mockResolvedValue({ number: 43, url: '', labels: [] }),
        close: vi.fn().mockResolvedValue(undefined),
      },
      aiur: { enqueueTodo, setSpendCap },
    });

    expect(result.ticket).toBe('43');
    expect(create).not.toHaveBeenCalled();
    expect(enqueueTodo).toHaveBeenCalledWith(['43']);
  });

  it('leaves an indeterminate dispatch for the caller to cancel before closing', async () => {
    const close = vi.fn().mockResolvedValue(undefined);
    const enqueueTodo = vi.fn().mockRejectedValue(new Error('dispatch unavailable'));
    const setSpendCap = vi.fn().mockResolvedValue({ state: 'active', cap_amount: '1.000000' });

    await expect(
      createDraftScopeTicket({
        repo: 'owner/instance',
        draftId: 'd_draft-3',
        hardCapMicroUsd: 1_000_000,
        choices: {
          genre: 'platformer',
          vibe: 'cozy',
          family: 'chunky-low-poly',
          world: 'island',
          players: 'single',
          pov: 'isometric',
        },
        issues: {
          create: vi.fn().mockResolvedValue({ number: 44, url: '' }),
          ensureLabel: vi.fn().mockResolvedValue(undefined),
          findByMarkers: vi.fn().mockResolvedValue(null),
          close,
        },
        aiur: { enqueueTodo, setSpendCap },
      }),
    ).rejects.toMatchObject({ message: 'draft_scope_dispatch_unconfirmed', ticket: '44' });

    expect(close).not.toHaveBeenCalled();
  });
});
