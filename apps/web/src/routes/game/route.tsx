import type { ScreenRoute } from '../../app/screen';
import { GameScreen } from './GameScreen';
import { mergeRoute } from './merge/route';
import { releasesRoute } from './releases/route';
import { versionsRoute } from './versions/route';
import { AllowlistScreen } from './allowlist/AllowlistScreen';

export const route: ScreenRoute = {
  path: '/g/:gameId',
  element: <GameScreen />,
  chrome: 'app',
  auth: 'required',
  children: [versionsRoute, releasesRoute, mergeRoute, { path: 'assets', element: <AllowlistScreen /> }],
};
