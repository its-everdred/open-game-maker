import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  AnimationPreview,
  AudioPreview,
  CatalogueDetail,
  MapPreview,
  ModelPreview,
  SheetPreview,
} from '../../components/glass';
import { assetLicence } from '../catalogue/CatalogueScreen';
import { catalogueAsset, catalogueMediaUrl, cataloguePage, previewUrl, type Asset } from '../catalogue/api';

const audioKinds = new Set(['music', 'sfx', 'voice']);
const emptyFilters = { q: '', kind: '', style: '', pack: '', license: '', rights: '' };

function audioSource(asset: Asset): string | undefined {
  return catalogueMediaUrl(asset.previews.source ?? asset.previews.loop ?? asset.previews.clip);
}

export function CatalogueDetailScreen() {
  const { assetId = '' } = useParams();
  const navigate = useNavigate();
  const asset = useQuery({
    queryKey: ['catalogue-asset', assetId],
    queryFn: ({ signal }) => catalogueAsset(assetId, signal),
    enabled: !!assetId,
  });
  const kind = asset.data?.kind ?? '';
  const resources = useMemo(
    () =>
      (asset.data?.sourceResources ?? []).flatMap((entry) => {
        const url = catalogueMediaUrl(entry.url);
        return url ? [{ path: entry.path, url }] : [];
      }),
    [asset.data?.sourceResources],
  );
  const alternatives = useQuery({
    queryKey: ['catalogue-audio-alternatives', kind],
    queryFn: ({ signal }) => cataloguePage({ ...emptyFilters, kind }, null, signal),
    enabled: audioKinds.has(kind),
  });
  const models = useQuery({
    queryKey: ['catalogue-related-models', asset.data?.pack.id],
    queryFn: ({ signal }) => cataloguePage({ ...emptyFilters, kind: 'model', pack: asset.data!.pack.id }, null, signal),
    enabled: kind === 'model' && !!asset.data,
  });
  if (asset.isPending) return <p>Loading…</p>;
  if (!asset.data) return <p role="alert">Could not load the asset.</p>;
  const item = asset.data;
  const license = assetLicence(item);
  const source = catalogueMediaUrl(item.previews.source);
  const image = catalogueMediaUrl(item.previews.sheet) ?? previewUrl(item);
  const audio = audioSource(item);
  const alternative = alternatives.data?.assets.find((other) => other.id !== item.id && audioSource(other));
  const track = (entry: Asset) => ({
    url: audioSource(entry)!,
    title: entry.title,
    pack: entry.pack.title,
    license: assetLicence(entry),
  });
  const clips = (item.clips ?? []).map((clip) => ({ ...clip, thumb: catalogueMediaUrl(clip.thumb) }));
  const sheet = item.sprite?.sheet;
  const animation = item.sprite?.animations.find(
    (entry) =>
      entry.fps &&
      entry.fps > 0 &&
      entry.frames.length > 0 &&
      entry.frames.every(
        (frame) => Number.isInteger(frame) && frame >= 0 && frame < (sheet?.cols ?? 0) * (sheet?.rows ?? 0),
      ),
  );
  let player = image ? <img src={image} alt={item.title} /> : <p>Preview unavailable</p>;
  if (kind === 'animation' && source && clips.length)
    player = <AnimationPreview source={source} clips={clips} license={license} resources={resources} />;
  else if (kind === 'model' && source)
    player = (
      <ModelPreview
        source={source}
        title={item.title}
        license={license}
        resources={resources}
        related={[item, ...(models.data?.assets ?? []).filter((entry) => entry.id !== item.id)].map((entry) => ({
          id: entry.id,
          title: entry.title,
          image: previewUrl(entry),
          selected: entry.id === item.id,
        }))}
        onSelect={(id) => navigate(`/all/catalogue/asset/${encodeURIComponent(id)}`)}
      />
    );
  else if (kind === 'map' && (source || image))
    player = <MapPreview source={(source ?? image)!} title={item.title} pack={item.pack.title} license={license} />;
  else if (audioKinds.has(kind) && audio)
    player = <AudioPreview tracks={alternative ? [track(item), track(alternative)] : [track(item)]} />;
  else if (
    kind === 'sprite' &&
    catalogueMediaUrl(item.previews.sheet) &&
    sheet &&
    animation &&
    !sheet.spacing_px &&
    !sheet.margin_px &&
    sheet.frame_w > 0 &&
    sheet.frame_h > 0 &&
    sheet.cols > 0 &&
    sheet.rows > 0
  )
    player = (
      <SheetPreview
        source={catalogueMediaUrl(item.previews.sheet)!}
        title={item.title}
        columns={sheet.cols}
        rows={sheet.rows}
        frames={animation.frames.length}
        frameIndices={animation.frames}
        fps={animation.fps!}
        frameAspect={sheet.frame_w / sheet.frame_h}
      />
    );
  return (
    <CatalogueDetail
      title={item.title}
      subtitle={kind === 'map' ? undefined : item.pack.title}
      overlay={kind === 'map'}
      onBack={() => navigate('/all/catalogue')}
    >
      {player}
    </CatalogueDetail>
  );
}
