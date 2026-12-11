import type { ScreenRoute } from '../../app/screen';
import { EnergyScreen } from '../../features/energy/EnergyScreen';
import { SettingsScreen } from './SettingsScreen';

export const route: ScreenRoute = {
  path: '/settings',
  element: <SettingsScreen />,
  children: [{ path: 'energy', element: <EnergyScreen /> }],
  chrome: 'app',
  auth: 'required',
};
