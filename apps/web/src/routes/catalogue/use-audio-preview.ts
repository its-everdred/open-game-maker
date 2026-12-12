import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { catalogueWaveform, type Asset } from './api';

const EMPTY_PEAKS: readonly number[] = [];

/** Share the file-revision cache and pending retry interval across catalogue and album views. */
export function useCatalogueWaveform(asset: Asset, enabled = true) {
  const waveform = asset.waveform;
  const query = useQuery({
    queryKey: ['catalogue-waveform', asset.id, waveform?.url],
    queryFn: ({ signal }) => catalogueWaveform(waveform!.url, signal),
    enabled: enabled && !!waveform?.source && !!waveform.url && !waveform.peaks,
    retry: false,
    staleTime: Infinity,
    refetchInterval: (query) => (query.state.data?.pending ? (query.state.data.retryAfterMs ?? 3000) : false),
  });
  return waveform?.peaks ?? query.data?.peaks ?? EMPTY_PEAKS;
}

export type AudioTilePlayer = ReturnType<typeof useAudioTilePlayer>;

/** One audio element keeps previews mutually exclusive, and only loads media after Play. */
export function useAudioTilePlayer() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const current = useRef<string | null>(null);
  const attempt = useRef(0);
  const [playing, setPlaying] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  useEffect(
    () => () => {
      attempt.current++;
      audio.current?.pause();
    },
    [],
  );
  const stop = useCallback(() => {
    attempt.current++;
    audio.current?.pause();
    current.current = null;
    setPlaying(null);
    setProgress(0);
  }, []);
  return {
    playing,
    current: current.current,
    progress,
    stop,
    toggle(id: string, url: string) {
      audio.current ??= new Audio();
      const element = audio.current;
      if (current.current === id && !element.paused) {
        attempt.current++;
        element.pause();
        setPlaying(null);
        return;
      }
      if (current.current !== id) {
        element.pause();
        element.src = url;
        current.current = id;
        setProgress(0);
      }
      const active = ++attempt.current;
      element.ontimeupdate = () => {
        if (attempt.current === active)
          setProgress(
            Number.isFinite(element.duration) && element.duration > 0 ? element.currentTime / element.duration : 0,
          );
      };
      element.onended = () => {
        if (attempt.current !== active) return;
        setPlaying(null);
        setProgress(1);
      };
      element.onerror = () => {
        if (attempt.current === active) setPlaying(null);
      };
      setPlaying(id);
      void element.play().catch(() => {
        if (attempt.current === active) setPlaying(null);
      });
    },
  };
}
