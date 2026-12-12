// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, expect, it } from 'vitest';
import { useMapNavigation } from './use-map-navigation';

afterEach(cleanup);

it('closes Map without losing the selected scene for other panels', () => {
  const search = '?mode=edit&scene=cellar&rev=3';
  const { result } = renderHook(() => ({ navigation: useMapNavigation('game'), search: useLocation().search }), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={[`/g/game${search}`]}>{children}</MemoryRouter>
    ),
  });
  expect(result.current.navigation.scene).toBe('cellar');
  act(() => result.current.navigation.close());
  expect(result.current.navigation.scene).toBeNull();
  expect(result.current.search).toBe(search);
  act(() => result.current.navigation.sceneOpened());
  expect(result.current.navigation.scene).toBe('cellar');
});
