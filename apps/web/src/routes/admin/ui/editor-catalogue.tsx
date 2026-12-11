import { useState } from 'react';
import { Icon } from '../../../components/Icon';
import {
  GlassActivityRow,
  GlassButton,
  GlassEditorChangeCount,
  GlassEditorChip,
  GlassEditorControl,
  GlassEditorControlGroup,
  GlassEditorPanel,
  GlassEditorRail,
  GlassEditorSearch,
  GlassEditorThumbnail,
  GlassEditorTile,
  GlassReviewRow,
  GlassSegmented,
  GlassSlider,
  GlassSwatches,
} from '../../../components/glass';
import { LIBRARY_BROWSE_OPTIONS } from '../../../features/editor/library/library-filter';
import type { Collection, Entry } from './catalogue';

const demoThumbnail = '/proto/art/dungeon.png';
const noop = () => undefined;

function EditorPanelDemo() {
  const [value, setValue] = useState(6);
  const [saved, setSaved] = useState(4);
  const changed = value !== saved;
  return (
    <div className="ui-editor-panel-demo">
      <GlassEditorPanel
        title="Visuals"
        headerActions={<GlassEditorChangeCount count={Number(changed)} />}
        footer={
          <>
            <GlassButton tone="ghost" onClick={() => setValue(saved)} disabled={!changed}>
              Revert
            </GlassButton>
            <GlassButton tone="go" onClick={() => setSaved(value)} disabled={!changed}>
              Save as default
            </GlassButton>
          </>
        }
      >
        <GlassEditorControlGroup label="Lighting">
          <GlassEditorControl label="God rays" value={value / 10} changed={changed}>
            <GlassSlider
              aria-label="God rays"
              value={value}
              max={10}
              fillTone="create"
              onChange={(event) => setValue(Number(event.target.value))}
            />
          </GlassEditorControl>
        </GlassEditorControlGroup>
      </GlassEditorPanel>
    </div>
  );
}

function EditorPicksDemo() {
  const [panel, setPanel] = useState('map');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('type');
  const [selected, setSelected] = useState(true);
  return (
    <div className="ui-editor-picks-demo">
      <GlassEditorRail
        picks={['Map', 'Visuals'].map((label) => {
          const id = label.toLowerCase();
          return {
            id,
            label,
            icon: <Icon name={id === 'map' ? 'map' : 'sun'} />,
            active: id === panel,
            onPick: () => setPanel(id),
          };
        })}
      />
      <div className="ui-demo-stack">
        <GlassEditorSearch value={search} onValueChange={setSearch} />
        <GlassSegmented
          label="Filter assets"
          density="compact"
          options={LIBRARY_BROWSE_OPTIONS}
          value={filter}
          onValueChange={setFilter}
        />
        <div className="ui-demo-row">
          <GlassEditorChip label="Ground" selected={selected} onPick={() => setSelected(!selected)} />
          <GlassEditorThumbnail
            label="Dungeon"
            url={demoThumbnail}
            selected={selected}
            onPick={() => setSelected(!selected)}
          />
        </div>
      </div>
    </div>
  );
}

function ArenaControlsDemo() {
  const [count, setCount] = useState(2);
  const [tint, setTint] = useState('natural');
  return (
    <div className="ui-demo-stack">
      <GlassEditorTile label="Goblin" thumbnail={demoThumbnail} count={count} onClick={() => setCount(count + 1)} />
      <GlassEditorControl label="Tint">
        <GlassSwatches
          label="Tint"
          options={[
            { value: 'natural', label: 'Natural', color: 'var(--ink)' },
            { value: 'warm', label: 'Warm', color: 'var(--orange)' },
            { value: 'cool', label: 'Cool', color: 'var(--blue)' },
          ]}
          value={tint}
          onValueChange={setTint}
        />
      </GlassEditorControl>
    </div>
  );
}

function EditorMenuRowsDemo() {
  return (
    <div className="ui-demo-stack">
      <GlassReviewRow title="UI kit" subtitle="Round 4" media={<img src={demoThumbnail} alt="" />} onClick={noop} />
      <GlassActivityRow
        title="Forest road"
        detail="Placing tree clusters"
        state="work"
        status="Working"
        progress={55}
        onSelect={noop}
      />
    </div>
  );
}

function entry(
  id: string,
  names: string[],
  rule: string,
  demo: NonNullable<Entry['demo']>,
  status: Entry['status'] = 'use',
): Entry {
  return {
    id,
    name: names.join(', '),
    status,
    rule,
    importLine: `import { ${names.join(', ')} } from '../components/glass';`,
    exports: names,
    material: 'glass',
    demo,
  };
}

export const EDITOR_COLLECTION: Collection = {
  id: 'editor',
  title: 'Editor panels',
  rule: 'Use the rail to open editor panels over the live game. Populate controls and assets from the game.',
  entries: [
    entry(
      'editor-panel',
      ['GlassEditorPanel', 'GlassEditorChangeCount', 'GlassEditorControl', 'GlassEditorControlGroup'],
      'Collapsible sheet or drawer with a fixed footer and scrolling controls.',
      () => <EditorPanelDemo />,
      'preferred',
    ),
    entry(
      'editor-picks',
      ['GlassEditorRail', 'GlassEditorSearch', 'GlassEditorChip', 'GlassEditorThumbnail'],
      'Icon-only panel picks and controls for filtering and choosing map assets.',
      () => <EditorPicksDemo />,
    ),
    entry(
      'editor-palette',
      ['GlassEditorTile', 'GlassSwatches'],
      'A compact palette tile with an optional count, and named tint choices.',
      () => <ArenaControlsDemo />,
    ),
    entry(
      'editor-activity',
      ['GlassReviewRow'],
      'A featured review above the clickable activity rows in the edit menu.',
      () => <EditorMenuRowsDemo />,
    ),
  ],
};
