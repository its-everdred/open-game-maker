import type { ScreenRoute } from '../../app/screen';
import { ResourcesRoute } from './ResourcesRoute';
import { SettingsScreen } from './SettingsScreen';

export const route: ScreenRoute = {
  path: '/settings',
  element: <SettingsScreen />,
  children: [{ path: 'energy', element: <ResourcesRoute /> }],
  chrome: 'app',
  auth: 'required',
};
