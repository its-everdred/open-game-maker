import { useCallback, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

export function useMapNavigation() {
  const [params, setParams] = useSearchParams();
  const scene = params.get('scene');
  const [open, setOpen] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [revision, setRevision] = useState(0);
  const navigation = useRef({ params, setParams });
  navigation.current = { params, setParams };

  const close = useCallback(() => {
    setChoosing(false);
    const { params, setParams } = navigation.current;
    if (!params.has('scene')) return;
    const next = new URLSearchParams(params);
    next.delete('scene');
    next.delete('rev');
    setParams(next, { replace: true });
  }, []);

  const toggleScenes = useCallback(() => setChoosing((value) => !value), []);
  const sceneOpened = useCallback(() => setChoosing(false), []);
  const saved = useCallback((id: string) => {
    setRevision((value) => value + 1);
    const { params, setParams } = navigation.current;
    if (id === params.get('scene')) return;
    const next = new URLSearchParams(params);
    next.set('scene', id);
    next.delete('rev');
    next.delete('scenario');
    setParams(next, { replace: true });
  }, []);

  return { scene, open, setOpen, choosing, revision, close, toggleScenes, sceneOpened, saved };
}
