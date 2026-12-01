import { basename } from 'node:path';

import {
  AssetAllowlist,
  AssetPackRules,
  serializeAssetAllowlist,
  serializeAssetPackRules,
  updateAssetAllowlist as updateList,
  updateAssetPackRules,
} from '@ogm/contracts';

import { mainHead } from '../boundary/inputs.js';
import { GitHubRequestError } from '../github-request.js';
import { refused } from '../result.js';
import type { CommitResult } from '../types.js';
import type { OperationContext } from './context.js';
import { createCommit, createTreeFromFiles } from './git-data.js';
import type { ExtractCommitOp } from './operation-types.js';

/** Re-read on every retry so concurrent selections cannot overwrite one another. */
export async function updateAssetAllowlist(
  op: ExtractCommitOp<'update_asset_allowlist'>,
  context: OperationContext,
): Promise<CommitResult> {
  const repository = await context.repos.resolve(op.gameId);
  const slug = basename(repository.path);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug)) return refused('path', 'invalid game folder');
  const folder = `docs/${slug}`;
  const path = `${folder}/assets.allow.json`;
  const rulesPath = `${folder}/assets.pack-rules.json`;
  const github = await context.app.forOwner(repository.owner);
  const identity = await context.app.identity();
  for (let attempt = 0; attempt < 3; attempt++) {
    const base = await mainHead(github.request, repository);
    let current: AssetAllowlist = { version: 1, assets: [] };
    let rules: AssetPackRules = { version: 1, packs: [], excluded: [] };
    let hasRules = false;
    try {
      const result = await github.request<{ content: string; encoding: string }>(
        'GET /repos/{owner}/{repo}/contents/{path}',
        {
          owner: repository.owner,
          repo: repository.name,
          path,
          ref: base,
        },
      );
      if (result.data.encoding !== 'base64') return refused('denylist', 'invalid allowlist encoding', path);
      current = AssetAllowlist.parse(JSON.parse(Buffer.from(result.data.content, 'base64').toString('utf8')));
    } catch (error) {
      if (!(error instanceof GitHubRequestError && error.status === 404)) throw error;
    }
    try {
      const result = await github.request<{ content: string; encoding: string }>(
        'GET /repos/{owner}/{repo}/contents/{path}',
        {
          owner: repository.owner,
          repo: repository.name,
          path: rulesPath,
          ref: base,
        },
      );
      if (result.data.encoding !== 'base64') return refused('denylist', 'invalid pack rules encoding', rulesPath);
      rules = AssetPackRules.parse(JSON.parse(Buffer.from(result.data.content, 'base64').toString('utf8')));
      hasRules = true;
    } catch (error) {
      if (!(error instanceof GitHubRequestError && error.status === 404)) throw error;
    }
    if (
      !op.additions.length &&
      !op.removals.length &&
      !op.packAdditions?.length &&
      !op.packRemovals?.length &&
      !op.exclusions?.length &&
      !op.restore?.length
    )
      return {
        ok: true,
        sha: base,
        allowlist: current,
        ...(hasRules && op.includePackRules ? { packRules: rules } : {}),
      };
    const next = updateList(current, op.additions, op.removals);
    const nextRules = updateAssetPackRules(rules, {
      packAdditions: op.packAdditions,
      packRemovals: op.packRemovals,
      exclusions: op.exclusions,
      restore: op.restore,
    });
    const content = serializeAssetAllowlist(next);
    const rulesContent = serializeAssetPackRules(nextRules);
    const listChanged = content !== serializeAssetAllowlist(current);
    const rulesChanged = rulesContent !== serializeAssetPackRules(rules);
    if (!listChanged && !rulesChanged)
      return {
        ok: true,
        sha: base,
        allowlist: current,
        ...(hasRules && op.includePackRules ? { packRules: rules } : {}),
      };
    const files = [
      ...(listChanged ? [{ path, content }] : []),
      ...(rulesChanged ? [{ path: rulesPath, content: rulesContent }] : []),
    ];
    const verdict = await context.gate.evaluate({
      kind: op.kind,
      gameId: op.gameId,
      repository,
      sha: base,
      files,
      gamePath: folder,
    });
    if (!verdict.allowed) return { ok: false, verdict };
    try {
      const parent = await github.request<{ tree: { sha: string } }>(
        'GET /repos/{owner}/{repo}/git/commits/{commit_sha}',
        {
          owner: repository.owner,
          repo: repository.name,
          commit_sha: base,
        },
      );
      const tree = await createTreeFromFiles(github.request, repository, files, parent.data.tree.sha);
      const sha = await createCommit(github.request, repository, `assets: update ${slug}`, tree, identity, [base]);
      await github.request('PATCH /repos/{owner}/{repo}/git/refs/{ref}', {
        owner: repository.owner,
        repo: repository.name,
        ref: 'heads/main',
        sha,
        force: false,
      });
      return {
        ok: true,
        sha,
        allowlist: next,
        ...((hasRules || rulesChanged) && op.includePackRules ? { packRules: nextRules } : {}),
      };
    } catch (error) {
      if (!(
        error instanceof GitHubRequestError &&
        error.status === 422 &&
        /fast.?forward|reference update failed/iu.test(error.message)
      ))
        throw error;
    }
  }
  return refused('denylist', 'main moved during allowlist update');
}
