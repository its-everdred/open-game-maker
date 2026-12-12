import type { MouseEvent } from 'react';
import { CatalogueTileFrame, CatalogueTileImage, CatalogueWaveform, LicenceBadge } from '../Catalogue';
import { CatalogueIcon } from '../CatalogueIcon';
import { GlassButton, GlassOrb } from '../Glass';
import { GlassDialog } from '../GlassDialog';
import type { AssetBrowserCategory, AssetBrowserImage, AssetBrowserItem } from './types';

export function BrowserImage({ image, icon = 'art' }: { image?: AssetBrowserImage; icon?: string }) {
  if (!image) {
    return (
      <span className="catalogue-image-fallback">
        <CatalogueIcon name={icon} size={30} />
      </span>
    );
  }
  return (
    <CatalogueTileImage key={image.src} src={image.src} className={`asset-browser-image-${image.mode ?? 'cover'}`} />
  );
}

export function itemImage(item: AssetBrowserItem): AssetBrowserImage | undefined {
  return item.image ? { src: item.image, mode: item.imageMode } : undefined;
}

export function BrowserCategoryCard({
  category,
  onOpen,
}: {
  category: AssetBrowserCategory;
  onOpen(event: MouseEvent<HTMLButtonElement>): void;
}) {
  const images = category.images ?? [];
  const mosaic = !category.thumb && !category.waveform && category.count > 4 && images.length >= 4;
  return (
    <CatalogueTileFrame
      aria-label={`${category.label}, ${category.count} assets`}
      title={category.label}
      subtitle={category.subtitle}
      className="asset-browser-category"
      onClick={onOpen}
      media={
        <>
          {mosaic ? (
            <span className="asset-browser-mosaic">
              {images.slice(0, 4).map((image, index) => (
                <BrowserImage key={index} image={image} />
              ))}
            </span>
          ) : (
            <BrowserImage image={category.thumb ?? images[0]} icon={category.icon} />
          )}
          {category.waveform && (
            <span className="asset-browser-category-wave">
              <CatalogueWaveform peaks={category.waveform} />
            </span>
          )}
          <span className="asset-browser-child-count">{category.count}</span>
        </>
      }
    />
  );
}

export function BrowserMarker({ item, selected }: { item: AssetBrowserItem; selected: boolean }) {
  const status = selected ? 'selected' : (item.state ?? 'unallowed');
  return (
    <span className={`asset-browser-marker is-${status}`} aria-hidden="true">
      <CatalogueIcon name={status === 'allowed' ? 'like' : status === 'disliked' ? 'dislike' : 'check'} size={16} />
    </span>
  );
}

export const browserStateLabels = { allowed: 'Allowed', unallowed: 'Not yet allowed', disliked: 'Disliked' };

export function BrowserAssetCard({
  item,
  selected,
  onToggle,
  onOpen,
}: {
  item: AssetBrowserItem;
  selected: boolean;
  onToggle(): void;
  onOpen?: () => void;
}) {
  const stateLabel = item.state && browserStateLabels[item.state];
  return (
    <div className="asset-browser-card-wrap">
      <CatalogueTileFrame
        title={item.name}
        subtitle={(item.state !== 'allowed' ? stateLabel : undefined) ?? item.subtitle ?? ''}
        aria-label={[item.name, stateLabel].filter(Boolean).join(', ')}
        aria-pressed={item.state === 'disliked' ? undefined : selected}
        aria-haspopup={item.state === 'disliked' ? 'dialog' : undefined}
        className="asset-browser-asset"
        data-asset-state={item.state}
        onClick={onToggle}
        media={
          <>
            <BrowserImage image={itemImage(item)} icon={item.kind} />
            {item.license && item.license !== 'In-game' && <LicenceBadge kind={item.license} />}
            {item.ours && <span className="asset-browser-ours">Ours</span>}
            <BrowserMarker item={item} selected={selected} />
          </>
        }
      />
      {onOpen && item.state !== 'disliked' && (
        <GlassOrb className="asset-browser-card-detail" aria-label={`Details for ${item.name}`} onClick={onOpen}>
          <CatalogueIcon name="info" size={16} />
        </GlassOrb>
      )}
    </div>
  );
}

export function BrowserDislikeSheet({
  item,
  onClose,
  onAllow,
}: {
  item: AssetBrowserItem;
  onClose(): void;
  onAllow?: () => void;
}) {
  const date = item.dislike?.at ? new Date(item.dislike.at) : undefined;
  const when = date && Number.isFinite(date.getTime()) ? date.toLocaleDateString() : item.dislike?.at;
  return (
    <GlassDialog
      className="asset-browser-dislike-sheet"
      backdropClassName="asset-browser-dislike-scrim"
      closeOnBackdrop
      onClose={onClose}
      title={
        <span className="asset-browser-dislike-heading">
          <span className="asset-browser-dislike-image">
            <BrowserImage image={itemImage(item)} icon={item.kind} />
          </span>
          <span>
            {item.name}
            {item.pack && <small>{item.pack}</small>}
          </span>
        </span>
      }
    >
      {item.dislike && (
        <div className="asset-browser-dislike-facts">
          {when && (
            <div>
              <CatalogueIcon name="calendar" />
              <span>
                Disliked <time dateTime={item.dislike.at}>{when}</time>
              </span>
            </div>
          )}
          {item.dislike.note && (
            <div>
              <CatalogueIcon name="message" />
              <q>{item.dislike.note}</q>
            </div>
          )}
          {item.dislike.source && (
            <div>
              <CatalogueIcon name="ui-kit" />
              <span>{item.dislike.source}</span>
            </div>
          )}
        </div>
      )}
      <div className="asset-browser-dislike-actions">
        <GlassButton onClick={onClose}>Keep hidden</GlassButton>
        {onAllow && item.canAllow !== false && (
          <GlassButton tone="info" onClick={onAllow}>
            Allow
          </GlassButton>
        )}
      </div>
    </GlassDialog>
  );
}
