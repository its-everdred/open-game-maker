import { createRoot } from 'react-dom/client';
import { useState, type ReactNode } from 'react';
import {
  AnimationPreview,
  AudioPreview,
  CatalogueDetail,
  MapPreview,
  ModelPreview,
  SheetPreview,
} from '../../src/components/glass';
import '../../src/glass-tokens.css';
import '../../src/components/glass/glass.css';

// Supply real catalogue media URLs through query parameters; this preview never embeds asset files.
const query = new URLSearchParams(location.search);
const kind = query.get('kind');
const source = query.get('source') ?? '';
const second = query.get('second');
const title = query.get('title') ?? 'Preview';
const license = query.get('license') ?? undefined;
const clip = query.get('clip') ?? '';
const resources = query.getAll('resource').flatMap((entry) => {
  const split = entry.indexOf('=');
  return split > 0 ? [{ path: entry.slice(0, split), url: entry.slice(split + 1) }] : [];
});
let story = null;
if (source && kind === 'animation' && clip)
  story = (
    <AnimationPreview
      source={source}
      rigSource={query.get('rig') ?? undefined}
      license={license}
      clips={[{ name: clip, duration_s: Number(query.get('duration')) || 1 }]}
      resources={resources}
    />
  );
if (source && kind === 'model')
  story = <ModelPreview source={source} title={title} license={license} resources={resources} />;
if (source && kind === 'map') story = <MapPreview source={source} title={title} pack="" license="" />;
if (source && kind === 'audio') {
  const first = { url: source, title, pack: '', license: '' };
  story = <AudioPreview tracks={second ? [first, { ...first, url: second, title: 'B' }] : [first]} />;
}
if (source && kind === 'sheet')
  story = (
    <SheetPreview
      source={source}
      title={title}
      columns={Number(query.get('columns')) || 1}
      rows={Number(query.get('rows')) || 1}
      frames={Number(query.get('frames')) || 1}
      fps={Number(query.get('fps')) || 1}
      frameAspect={Number(query.get('aspect')) || 1}
    />
  );
function FrameStory({ children }: { children: ReactNode }) {
  const [action, setAction] = useState('');
  return (
    <>
      <CatalogueDetail
        title={title}
        subtitle={query.get('subtitle') ?? undefined}
        onBack={() => setAction('Back')}
        onFlag={() => setAction('Useful for a game')}
      >
        {children}
      </CatalogueDetail>
      {action && <output aria-live="polite">{action}</output>}
    </>
  );
}
createRoot(document.getElementById('root')!).render(
  query.has('frame') && story ? <FrameStory>{story}</FrameStory> : story,
);
