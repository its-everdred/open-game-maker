import { AssetsLockSchema, StrictDesignDocSchema, gameSourcePath, type DesignDoc } from '@ogm/contracts';
import { sceneryFromDesign } from '@gm/sdk/scenery';
import { DESIGN_DIR_NON_DOCS } from '@gm/sdk/vite';
import type { GameRepository, GitHubRequest } from '../types.js';
import { readGameFolder } from './game-folder.js';

const nonDocs = new Set(DESIGN_DIR_NON_DOCS);

/** Split the effective artifact back over the source documents that own its keys. */
export async function distributeDesign(
  request: GitHubRequest,
  repository: GameRepository,
  base: string,
  effective: DesignDoc,
) {
  const folder = await readGameFolder({ request, repository, sha: base, gamePath: repository.path });
  if (folder.truncated) throw new Error('design source tree is truncated');
  const entries = folder.entries.filter(
    (entry) => /^design\/[^/]+\.json$/u.test(entry.path) && !nonDocs.has(entry.path.slice(7)),
  );
  const documents = await Promise.all(
    entries.map(async (entry) => {
      if (entry.type !== 'blob' || entry.mode !== '100644') throw new Error(`invalid design file: ${entry.path}`);
      const blob = await request<{ content: string; encoding: string }>(
        'GET /repos/{owner}/{repo}/git/blobs/{file_sha}',
        {
          ...repository,
          repo: repository.name,
          file_sha: entry.sha,
        },
      );
      if (blob.data.encoding !== 'base64') throw new Error(`invalid design encoding: ${entry.path}`);
      const doc = StrictDesignDocSchema.parse(JSON.parse(Buffer.from(blob.data.content, 'base64').toString('utf8')));
      if (doc.schemaVersion !== effective.schemaVersion) throw new Error(`design schema mismatch: ${entry.path}`);
      return { path: entry.path, doc };
    }),
  );
  const pending: DesignDoc = structuredClone(effective);
  const extraFiles: { path: string; content: string }[] = [];
  const generatedScenery =
    'scenery.settings' in effective.globals && !documents.some(({ doc }) => 'scenery.settings' in doc.globals);
  if (generatedScenery) {
    const lockEntry = folder.entries.find(({ path }) => path === 'assets.lock.json');
    if (!lockEntry || lockEntry.type !== 'blob' || lockEntry.mode !== '100644')
      throw new Error('scenery assets lock missing');
    const blob = await request<{ content: string; encoding: string }>(
      'GET /repos/{owner}/{repo}/git/blobs/{file_sha}',
      {
        ...repository,
        repo: repository.name,
        file_sha: lockEntry.sha,
      },
    );
    if (blob.data.encoding !== 'base64') throw new Error('invalid assets lock encoding');
    const lock = AssetsLockSchema.parse(JSON.parse(Buffer.from(blob.data.content, 'base64').toString('utf8')));
    extraFiles.push({
      path: gameSourcePath(repository.path, 'scenery.json'),
      content: `${JSON.stringify(sceneryFromDesign(effective, lock.assets), null, 2)}\n`,
    });
    for (const key of ['scenery.settings', 'scenery.lighting', 'scenery.terrain', 'scenery.backdrop'])
      delete pending.globals[key];
    for (const [id, entity] of Object.entries(pending.entities))
      if (entity.prefab.startsWith('scenery:')) delete pending.entities[id];
  }
  const seenGlobals = new Set<string>();
  const seenEntities = new Set<string>();
  for (const { doc } of documents) {
    for (const [section, seen] of [
      ['globals', seenGlobals],
      ['entities', seenEntities],
    ] as const) {
      for (const key of Object.keys(doc[section])) {
        if (seen.has(key)) throw new Error(`duplicate design ${section} key: ${key}`);
        seen.add(key);
        if (Object.hasOwn(effective[section], key)) {
          // The two sections have different value types; copying via entries preserves their values.
          Object.assign(doc[section], { [key]: effective[section][key] });
          delete pending[section][key];
        } else delete doc[section][key];
      }
    }
  }
  let destination = documents.find(({ path }) => path === 'design/design.json');
  if (!destination && (Object.keys(pending.globals).length || Object.keys(pending.entities).length)) {
    destination = {
      path: 'design/design.json',
      doc: { schemaVersion: effective.schemaVersion, globals: {}, entities: {} },
    };
    documents.push(destination);
  }
  if (destination) {
    Object.assign(destination.doc.globals, pending.globals);
    Object.assign(destination.doc.entities, pending.entities);
  }
  return [
    ...extraFiles,
    ...documents.map(({ path, doc }) => ({
      path: gameSourcePath(repository.path, path),
      content: `${JSON.stringify(doc, null, 2)}\n`,
    })),
  ];
}
