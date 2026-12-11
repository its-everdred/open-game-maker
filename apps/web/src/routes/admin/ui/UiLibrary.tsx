import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';

import { Icon } from '../../../components/Icon';
import { GlassOrb, GlassSegmented, GlassSwitch, GlassTag } from '../../../components/glass';
import { useTheme, type Theme } from '../../../features/settings/theme';
import { COLLECTIONS, type Entry, type Status } from './catalogue';
import './ui-library.css';

type Width = 'phone' | 'desktop';

const STATUS_LABEL: Record<Status, string> = {
  preferred: 'Preferred',
  use: 'Use',
  discouraged: 'Discouraged',
  deprecated: 'Deprecated',
};

/** /admin/ui: the UI library catalogue. Each collection has a stable link, /admin/ui#<collection>. */
export function UiLibrary() {
  const [theme, setTheme] = useTheme();
  const [width, setWidth] = useState<Width>('desktop');
  const navigate = useNavigate();

  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  return (
    <div className="ui-library">
      <header className="ui-library-head">
        <GlassOrb aria-label="Back to admin" onClick={() => navigate('/admin')}>
          <Icon name="arrowLeft" />
        </GlassOrb>
        <h1>UI library</h1>
        <GlassSwitch
          aria-label="Light mode"
          checked={theme === 'light'}
          onCheckedChange={(light) => setTheme(light ? 'light' : 'dark')}
        />
        <GlassSegmented
          label="Width"
          value={width}
          onValueChange={(value) => setWidth(value as Width)}
          options={[
            { value: 'phone', label: 'Phone' },
            { value: 'desktop', label: 'Desktop' },
          ]}
        />
      </header>
      <nav aria-label="Collections" className="ui-library-nav">
        {COLLECTIONS.map((collection) => (
          <a key={collection.id} href={`#${collection.id}`}>
            {collection.title}
          </a>
        ))}
      </nav>
      {COLLECTIONS.map((collection) => (
        <section
          key={collection.id}
          id={collection.id}
          className="ui-collection"
          aria-labelledby={`${collection.id}-h`}
        >
          <h2 id={`${collection.id}-h`}>
            <a href={`#${collection.id}`}>{collection.title}</a>
          </h2>
          <p className="ui-collection-rule">{collection.rule}</p>
          {collection.entries.map((entry) => (
            <EntryView key={entry.id} entry={entry} width={width} />
          ))}
        </section>
      ))}
    </div>
  );
}

const MODES: Theme[] = ['dark', 'light'];

function EntryView({ entry, width }: { entry: Entry; width: Width }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard
      ?.writeText(entry.importLine)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1200);
      })
      .catch(() => undefined); /* no clipboard (insecure origin): the line stays selectable */
  };
  return (
    <article id={entry.id} className={`ui-entry is-${entry.status}`}>
      <div className="ui-entry-head">
        <h3>{entry.name}</h3>
        <GlassTag className={`ui-status is-${entry.status}`}>{STATUS_LABEL[entry.status]}</GlassTag>
        <GlassTag className="ui-material">{entry.material === 'glass' ? 'Glass' : 'Flat'}</GlassTag>
      </div>
      <p className="ui-entry-rule">{entry.rule}</p>
      {entry.importLine !== '–' && (
        <div className="ui-entry-import">
          <code>{entry.importLine}</code>
          <GlassOrb aria-label={copied ? 'Copied' : 'Copy import'} size="sm" onClick={copy}>
            <Icon name={copied ? 'check' : 'copy'} />
          </GlassOrb>
        </div>
      )}
      {entry.demo && (
        <div className={`ui-specimens is-${width}`}>
          {MODES.map((mode) => (
            <div key={mode} className="ui-specimen" data-ogm-theme={mode} data-testid={`specimen-${entry.id}-${mode}`}>
              {entry.demo?.()}
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
