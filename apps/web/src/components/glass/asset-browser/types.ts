import type { ReactNode } from 'react';
import type { LicenceKind } from '../Catalogue';

export type AssetBrowserSurface = 'catalogue' | 'newgame' | 'picks' | 'drawer' | 'allowlist';
export type AssetBrowserScope = 'allowed' | 'all';
export type AssetBrowserSort = 'pack' | 'az' | 'za';
export type AssetBrowserImage = { src: string; mode?: 'pixel' | 'contain' | 'cover' };

export type AssetBrowserItem = {
  id: string;
  name: string;
  pack?: string;
  subtitle?: string;
  image?: string;
  imageMode?: AssetBrowserImage['mode'];
  kind?: string;
  license?: LicenceKind;
  ours?: boolean;
  canAllow?: boolean;
  state?: 'allowed' | 'unallowed' | 'disliked';
  dislike?: { at: string; note?: string; source?: string };
  audio?: { src?: string; waveform?: readonly number[]; waveformUrl?: string; duration?: number };
};

export type AssetBrowserCategory = {
  id: string;
  label: string;
  subtitle?: string;
  count: number;
  icon?: string;
  thumb?: AssetBrowserImage;
  images?: readonly AssetBrowserImage[];
  waveform?: readonly number[];
  onClick(): void;
};

export type AssetBrowserGroup = { id: string; label?: string; items: readonly AssetBrowserItem[] };

export type AssetBrowserFacet = {
  label: string;
  icon?: 'camera' | 'view';
  options: readonly { id: string; label: string; selected: boolean; onClick(): void }[];
};

export type AssetBrowserWaveformLoader = (
  url: string,
  signal: AbortSignal,
) => Promise<{ peaks?: readonly number[]; pending?: boolean; retryAfterMs?: number }>;

export type GlassAssetBrowserProps = {
  surface?: AssetBrowserSurface;
  game?: { name: string; image?: string };
  scope?: AssetBrowserScope;
  onScopeChange?: (scope: AssetBrowserScope) => void;
  breadcrumbs: readonly { id: string; label: string; onClick(): void }[];
  categories?: readonly AssetBrowserCategory[];
  groups?: readonly AssetBrowserGroup[];
  tracks?: readonly AssetBrowserItem[];
  packs?: AssetBrowserFacet;
  facet?: AssetBrowserFacet;
  sort?: { value: AssetBrowserSort; onCycle(): void };
  selected: readonly AssetBrowserItem[];
  onToggle: (item: AssetBrowserItem) => void;
  onClear: () => void;
  onAllow?: (items: readonly AssetBrowserItem[]) => void;
  onDislike?: (items: readonly AssetBrowserItem[]) => void;
  onAttach?: (items: readonly AssetBrowserItem[]) => void;
  onOpenAsset?: (item: AssetBrowserItem) => void;
  loadWaveform?: AssetBrowserWaveformLoader;
  status?: ReactNode;
  footer?: ReactNode;
};
