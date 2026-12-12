import { useLocation, useSearchParams } from 'react-router';
import { EnergyScreen } from '../../features/energy/EnergyScreen';
import { resourcesBack } from './resources-location';

export function ResourcesRoute() {
  const [search] = useSearchParams();
  const { state } = useLocation();
  const gameId = search.get('game');

  if (gameId && /^[\w-]+$/u.test(gameId)) {
    return (
      <EnergyScreen
        key={gameId}
        context={{ kind: 'editor', gameId }}
        back={resourcesBack(state, `/g/${encodeURIComponent(gameId)}?mode=edit`)}
      />
    );
  }
  if (search.get('from') === 'games') {
    return <EnergyScreen key="games" context={{ kind: 'games' }} back={resourcesBack(state, '/all')} />;
  }
  return <EnergyScreen key="settings" context={{ kind: 'settings' }} back={resourcesBack(state, '/settings')} />;
}
