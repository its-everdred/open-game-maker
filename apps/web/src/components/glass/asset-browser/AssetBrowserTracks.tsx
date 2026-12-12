import { useEffect, useRef, useState } from 'react';
import { CatalogueWaveform } from '../Catalogue';
import { CatalogueIcon } from '../CatalogueIcon';
import { GlassOrb, GlassRow } from '../Glass';
import { BrowserImage, BrowserMarker, browserStateLabels } from './AssetBrowserCards';
import type { AssetBrowserItem, AssetBrowserWaveformLoader } from './types';

const emptyWaveform: readonly number[] = [];

function trackTime(duration: number | undefined) {
  if (duration === undefined || !Number.isFinite(duration) || duration < 0) return undefined;
  return `${Math.floor(duration / 60)}:${String(Math.floor(duration % 60)).padStart(2, '0')}`;
}

type Playback = { id: string; progress: number; playing: boolean; failed: boolean };

function RemoteTrackWaveform({
  url,
  load,
  progress,
  playing,
}: {
  url: string;
  load: AssetBrowserWaveformLoader;
  progress?: number;
  playing?: boolean;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [peaks, setPeaks] = useState<readonly number[]>();
  useEffect(() => {
    const element = row.current;
    if (!element) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setVisible(Boolean(entry?.isIntersecting)), {
      rootMargin: '100px',
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const shouldLoad = (visible || playing) && !peaks;
  useEffect(() => {
    if (!shouldLoad) return;
    const controller = new AbortController();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const fetchPeaks = () => {
      void load(url, controller.signal)
        .then((result) => {
          if (controller.signal.aborted) return;
          if (result.pending) timeout = setTimeout(fetchPeaks, result.retryAfterMs ?? 3000);
          else setPeaks(result.peaks ?? emptyWaveform);
        })
        .catch(() => {
          if (!controller.signal.aborted) setPeaks(emptyWaveform);
        });
    };
    fetchPeaks();
    return () => {
      controller.abort();
      clearTimeout(timeout);
    };
  }, [load, shouldLoad, url]);
  return (
    <div ref={row}>
      <CatalogueWaveform peaks={peaks ?? emptyWaveform} progress={progress} className="asset-browser-track-wave" />
    </div>
  );
}

export function AssetBrowserTracks({
  tracks,
  selected,
  onToggle,
  onOpenAsset,
  loadWaveform,
}: {
  tracks: readonly AssetBrowserItem[];
  selected: ReadonlySet<string>;
  onToggle(item: AssetBrowserItem): void;
  onOpenAsset?: (item: AssetBrowserItem) => void;
  loadWaveform?: AssetBrowserWaveformLoader;
}) {
  const player = useRef<HTMLAudioElement>(null);
  const [playback, setPlayback] = useState<Playback>();
  const playingSource = tracks.find((item) => item.id === playback?.id)?.audio?.src;

  useEffect(() => {
    const element = player.current;
    return () => {
      if (!element?.hasAttribute('src')) return;
      element.pause();
      element.removeAttribute('src');
      element.load();
    };
  }, []);

  useEffect(() => {
    const element = player.current;
    if (!element?.hasAttribute('src') || element.getAttribute('src') === playingSource) return;
    element.pause();
    element.removeAttribute('src');
    element.load();
    setPlayback(undefined);
  }, [playingSource]);

  const togglePlay = (item: AssetBrowserItem) => {
    const element = player.current;
    const src = item.audio?.src;
    if (!element || !src) return;
    if (element.getAttribute('src') !== src || playback?.id !== item.id) {
      element.src = src;
      setPlayback({ id: item.id, progress: 0, playing: false, failed: false });
    } else if (!element.paused) {
      element.pause();
      return;
    }
    void element.play().catch(() => {
      if (element.getAttribute('src') !== src || !element.paused) return;
      setPlayback((current) => (current?.id === item.id ? { ...current, playing: false, failed: true } : current));
    });
  };

  const update = (patch: Partial<Playback>) => {
    setPlayback((current) => current && { ...current, ...patch });
  };

  return (
    <div className="asset-browser-tracks">
      <audio
        ref={player}
        preload="none"
        onPlay={(event) => update({ playing: !event.currentTarget.paused, failed: false })}
        onPause={(event) => update({ playing: !event.currentTarget.paused })}
        onEnded={() => update({ playing: false, progress: 0 })}
        onError={(event) => {
          if (event.currentTarget.error) update({ playing: false, failed: true });
        }}
        onTimeUpdate={(event) => {
          const { currentTime, duration } = event.currentTarget;
          if (Number.isFinite(duration) && duration > 0) update({ progress: currentTime / duration });
        }}
      />
      {tracks.map((item) => {
        const active = playback?.id === item.id ? playback : undefined;
        const isSelected = selected.has(item.id);
        const isDisliked = item.state === 'disliked';
        const stateLabel = item.state && browserStateLabels[item.state];
        return (
          <GlassRow
            className="asset-browser-track"
            key={item.id}
            aria-current={active?.playing || undefined}
            data-selected={isSelected}
            data-asset-state={item.state}
          >
            <GlassOrb
              aria-label={`${active?.playing ? 'Pause' : 'Play'} ${item.name}`}
              className="asset-browser-track-player"
              disabled={!item.audio?.src}
              onClick={() => togglePlay(item)}
            >
              <BrowserImage
                image={item.image ? { src: item.image, mode: 'cover' } : undefined}
                icon={item.kind ?? 'audio'}
              />
              {item.audio?.src && (
                <span>
                  <CatalogueIcon name={active?.playing ? 'pause' : 'play'} size={22} />
                </span>
              )}
            </GlassOrb>
            <div className="asset-browser-track-content">
              <div className="asset-browser-track-name">{item.name}</div>
              {!item.audio?.waveform && item.audio?.waveformUrl && loadWaveform ? (
                <RemoteTrackWaveform
                  key={item.audio.waveformUrl}
                  url={item.audio.waveformUrl}
                  load={loadWaveform}
                  progress={active?.progress}
                  playing={active?.playing}
                />
              ) : (
                <CatalogueWaveform
                  peaks={item.audio?.waveform ?? emptyWaveform}
                  progress={active?.progress}
                  className="asset-browser-track-wave"
                />
              )}
              <div className="asset-browser-track-sub">
                {item.pack && <span>{item.pack}</span>}
                <span>{trackTime(item.audio?.duration)}</span>
              </div>
              {active?.failed && (
                <div className="asset-browser-track-sub" role="status">
                  Preview unavailable
                </div>
              )}
            </div>
            <GlassOrb
              className="asset-browser-track-select"
              aria-label={
                isDisliked ? `${item.name}, disliked` : [`Select ${item.name}`, stateLabel].filter(Boolean).join(', ')
              }
              aria-pressed={isDisliked ? undefined : isSelected}
              aria-haspopup={isDisliked ? 'dialog' : undefined}
              onClick={() => onToggle(item)}
            >
              <BrowserMarker item={item} selected={isSelected} />
            </GlassOrb>
            {onOpenAsset && !isDisliked && (
              <GlassOrb size="sm" aria-label={`Details for ${item.name}`} onClick={() => onOpenAsset(item)}>
                <CatalogueIcon name="info" size={16} />
              </GlassOrb>
            )}
          </GlassRow>
        );
      })}
    </div>
  );
}
