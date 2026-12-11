# Importing a standalone external game

An operator can fork an approved source repository, pin its provenance and build it outside the instance monorepo.
This workflow prepares an import; it does not register, publish or list a game as supported. The source and any changes
stay in the fork. A successful build is not a rights decision, a play test or a claim that a capability works.

## Before starting

Select a game whose source and asset rights have been reviewed. Review the exact upstream revision, adapter, license
files, every command and its dependencies. Treat source code, package install scripts and recipes as executable code:
run the build only in an isolated, disposable environment without secrets, access to valuable files, or unnecessary
network access. The command removes tokens from child environment variables; it is **not a sandbox** and cannot stop a
build from reading files or using the network. It does not apply an adapter automatically: the adapter and its lock or
patch evidence must already be committed in the checkout before the build.

Save a local, operator-reviewed JSON recipe. All revisions are full lowercase Git commit SHAs, and the SHA-256 values
are hashes of the raw tracked evidence files at the fork commit that is built. The adapter revision identifies the
adapter source; its evidence file should be the committed lockfile or patch record that binds the fork to that revision.
The tool checks the evidence file's bytes, not the correctness of an operator's license, adapter or capability claim.
Use `unknown` for capabilities that have not been verified on the target devices.

```json
{
  "version": 1,
  "upstream": { "repository": "example/game", "revision": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" },
  "engine": { "name": "Example", "version": "1.0", "toolchain": "Node 24.0.0" },
  "adapter": {
    "name": "example-adapter",
    "version": "1.0.0",
    "revision": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    "evidence": { "path": "adapter.lock", "sha256": "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc" }
  },
  "licenses": [
    {
      "path": "LICENSE",
      "sha256": "dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
      "description": "source license; check asset licenses separately"
    }
  ],
  "capabilities": [{ "name": "pause", "status": "unknown", "evidence": "not tested" }],
  "build": {
    "install": [{ "command": "pnpm", "args": ["install", "--frozen-lockfile"] }],
    "build": [{ "command": "pnpm", "args": ["build"] }],
    "artifact": "dist"
  }
}
```

`install` and `build` are non-empty arrays of executable/argument arrays, run in order at the repository root without
an implicit shell. Use the upstream project's package manager and a pinned toolchain, and include all license evidence
needed for the source and assets. Paths must be relative within the checkout, without `.` or `..` components; evidence
must be a tracked regular file, not a symlink. The output must be a file or directory at the recipe's artifact path.

## Fork, build and inspect

```sh
gm games import --recipe <recipe.json> --owner <github-owner> --checkout <new-checkout>
gm games import-build --checkout <new-checkout>
gm games import-status --checkout <new-checkout> --json
```

Forking uses the signed-in GitHub account, creates or reuses its fork under the requested owner, checks the fork's
parent and clones it into a new path outside any existing Git repository. The upstream revision must be in an
advertised branch or tag of the fork. The checkout starts detached at that revision so the operator can create a branch
and commit the adapter or other original-source changes before building. The record retains the fork's initial remote
head and the exact local commit used for the build. Push the chosen branch before registering or publishing it.

The build refuses a dirty checkout, a changed origin, mismatched tracked evidence and an existing artifact path. Its
install and build commands receive a limited environment and run sequentially. It refuses to mark a build successful
if those commands change the commit, leave uncommitted files, fail, or produce an empty, missing or symlinked artifact.
A failed attempt retains a `failed` status; inspect it and remove any output from that attempt before retrying. A lock
prevents concurrent builds. If a process is interrupted and leaves `.git/ogm-import.lock`, first confirm no import
build is still running before removing that lock.

The import record is local to the checkout at `.git/ogm-import.json`, with mode `0600`; it is not committed or copied
by Git. Export `gm games import-status --checkout <new-checkout> --json` to the operator's protected evidence store
when the record must survive a fresh clone. It contains the recipe, upstream revision, initial and built fork heads,
adapter and license evidence, capability claims, status and artifact digest. `sha256-tree-v1` traverses directories depth-first, sorting each directory's entries by name, and hashes each regular file as its UTF-8 path length, `:`, path, `:`, byte length, `:`, and raw bytes; a single file uses
`.` as its relative path. Empty directories are omitted. The digest identifies the output, but does not establish a
reproducible build: use a fresh isolated checkout and compare independent builds when reproducibility is required.

After preparing the fork's OGM manifest and daemon configuration, use `gm games register <slug> --repo <owner/repo>
--folder . --title <title> --checkout <new-checkout>` and the normal release checks. Registration and the existing
publisher have their own build and rights requirements; this recipe does not bypass them. The supported catalog and
second-instance proof are separate work.
