import { useLocation, useNavigationType, useParams } from 'react-router';
import { EnergyScreen } from '../../features/energy/EnergyScreen';
import { editorResourcesLocation, resourcesBack } from '../settings/resources-location';

export function EditorResourcesRoute() {
  const { gameId } = useParams<'gameId'>();
  const { search, state } = useLocation();
  const pushed = useNavigationType() === 'PUSH';
  if (!gameId) return null;
  const { back } = editorResourcesLocation(gameId, search);
  return (
    <div className="editor-resources-page">
      <EnergyScreen context={{ kind: 'editor', gameId }} back={resourcesBack(state, back, pushed)} />
    </div>
  );
}
