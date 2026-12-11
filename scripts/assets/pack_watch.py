"""The deterministic half of the weekly pack watch (skill `gm-pack-watch`): who we own packs from, which findings are
new, and what was already surfaced.

The agent does the looking (store pages, release lists, choosing themed sets); this module keeps the parts that must
not drift between runs: one artist list from the library, one key per finding so a card is never shown twice, the
last-checked time per source, and Kevin's card shape (2026-12-10: "i don't want to approve every item, more so sets
of 5+"), so a finding without themed sets of five or more pieces never reaches a card.

    python3 -I scripts/assets/pack_watch.py owned <assets-local>
    python3 -I scripts/assets/pack_watch.py fresh <state.json> <findings.json>
    python3 -I scripts/assets/pack_watch.py record <state.json> <findings.json> [--checked <source>=<YYYY-MM-DD>] ...
    python3 -I scripts/assets/pack_watch.py last <state.json> [<source>]
    python3 -I scripts/assets/pack_watch.py pending <assets-local> <state.json> [--since <YYYY-MM-DD>]

`pending` prints, one per line, every owned source (the `owned` artist keys) not recorded as checked on or after
`--since` (default today): the runner's measure of how much of the sweep is left.

`findings.json` is a list of findings:
``{"kind": "update" | "new-pack", "artist", "title", "url", "price", "licence", "change", "pack" (owned id, updates),
"version" or "released" (updates), "sets": [{"name", "items": [5+ names], "preview"}]}``.
The state file is private (mode 0600) and holds no download links: store pages only.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

KINDS = ("update", "new-pack")
MIN_SET_ITEMS = 5
PACK_PAGES = Path(__file__).resolve().parent / "version-watch" / "pack-pages.json"


def _read(path: Path) -> dict:
    try:
        value = json.loads(path.read_text())
    except (OSError, ValueError):
        return {}
    return value if isinstance(value, dict) else {}


def _text(value: object) -> str | None:
    return value.strip() if isinstance(value, str) and value.strip() else None


def store_page(value: object) -> str | None:
    """A public https store page with no query, credentials or download/purchase path; None otherwise."""
    raw = _text(value)
    if not raw:
        return None
    try:
        parts = urlsplit(raw)
        port = parts.port
    except ValueError:
        return None
    if parts.scheme != "https" or not parts.hostname or parts.username or parts.password or port:
        return None
    if re.search(r"/(?:download|purchase)(?:/|$)", parts.path, re.IGNORECASE):
        return None
    return urlunsplit(("https", parts.hostname.lower(), parts.path.rstrip("/") or "/", "", ""))


def version_key(value: str) -> str:
    """3.8, 3.8.0 and v3.8 are one release."""
    normalized = value.strip().lstrip("vV")
    if not re.fullmatch(r"\d+(?:\.\d+)*", normalized):
        return normalized
    parts = [part.lstrip("0") or "0" for part in normalized.split(".")]
    while len(parts) > 1 and parts[-1] == "0":
        parts.pop()
    return ".".join(parts)


def owned(root: Path) -> dict[str, list[dict]]:
    """Owned packs grouped by artist. The artist is the card's or pack's `artist` tag, else the pack's vendor."""
    pages = _read(PACK_PAGES)
    artists: dict[str, list[dict]] = {}
    packs = root / "packs"
    for folder in sorted(packs.iterdir()) if packs.is_dir() else []:
        manifest = _read(folder / "pack.json")
        if not folder.is_dir() or not manifest:
            continue
        card = _read(folder / "collection.card.json")
        info = card.get("collection_info") if isinstance(card.get("collection_info"), dict) else {}
        pack_id = _text(manifest.get("id")) or folder.name
        artist = (
            _text(card.get("artist"))
            or _text(manifest.get("artist"))
            or _text(manifest.get("vendor"))
            or _text(info.get("vendor"))
            or pack_id.split("-", 1)[0]
        )
        current = _text(manifest.get("current"))
        versions = manifest.get("versions") if isinstance(manifest.get("versions"), dict) else {}
        version = versions.get(current or "") if isinstance(versions.get(current or ""), dict) else {}
        sources = [
            (version.get("source") or {}).get("official") if isinstance(version.get("source"), dict) else None,
            (manifest.get("source") or {}).get("url") if isinstance(manifest.get("source"), dict) else None,
            (card.get("source") or {}).get("url") if isinstance(card.get("source"), dict) else None,
            pages.get(pack_id),
        ]
        url = next((page for page in map(store_page, sources) if page), None)
        artists.setdefault(artist.lower(), []).append(
            {
                "id": pack_id,
                "title": _text(manifest.get("title")) or _text(card.get("title")) or pack_id,
                "version": current or _text(info.get("version")),
                "url": url,
            }
        )
    return dict(sorted(artists.items()))


def finding_key(finding: dict) -> str:
    """One key per thing Kevin decides on: a new pack once, an update once per release (files added under an unchanged
    version carry the page's update date in `released`)."""
    url = store_page(finding.get("url")) or ""
    if finding.get("kind") == "update":
        version = version_key(_text(finding.get("version")) or "")
        return f"update|{url}|{version}|{_text(finding.get('released')) or ''}"
    return f"new-pack|{url}"


def problems(finding: object) -> list[str]:
    """Why a finding cannot become a card; empty when it can."""
    if not isinstance(finding, dict):
        return ["finding is not an object"]
    errors: list[str] = []
    if finding.get("kind") not in KINDS:
        errors.append(f"kind must be one of {', '.join(KINDS)}")
    for field in ("artist", "title", "price", "licence", "change"):
        if not _text(finding.get(field)):
            errors.append(f"{field} is missing")
    if not store_page(finding.get("url")):
        errors.append("url must be a public https store page (no download link)")
    if finding.get("kind") == "update":
        if not _text(finding.get("pack")):
            errors.append("an update names the owned pack id")
        if not (_text(finding.get("version")) or _text(finding.get("released"))):
            errors.append("an update names its version or release date")
    sets = finding.get("sets")
    if not isinstance(sets, list) or not sets:
        errors.append(f"a card offers themed sets of {MIN_SET_ITEMS}+ pieces, not single items")
        return errors
    for index, entry in enumerate(sets):
        name = _text(entry.get("name")) if isinstance(entry, dict) else None
        items = entry.get("items") if isinstance(entry, dict) else None
        distinct = {item.strip().lower() for item in items if _text(item)} if isinstance(items, list) else set()
        label = name or f"set {index + 1}"
        if not name:
            errors.append(f"{label} has no name")
        if len(distinct) < MIN_SET_ITEMS:
            errors.append(f"{label} has {len(distinct)} pieces; a set needs {MIN_SET_ITEMS}+")
        if not isinstance(entry, dict) or not _text(entry.get("preview")):
            errors.append(f"{label} has no preview image")
    return errors


def load_state(path: Path) -> dict:
    state = _read(path)
    surfaced = state.get("surfaced") if isinstance(state.get("surfaced"), dict) else {}
    sources = state.get("sources") if isinstance(state.get("sources"), dict) else {}
    return {"surfaced": surfaced, "sources": sources}


def save_state(path: Path, state: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    handle, temp = tempfile.mkstemp(dir=path.parent, prefix=".pack-watch-", suffix=".tmp")
    try:
        with os.fdopen(handle, "w") as out:
            json.dump(state, out, indent=2, sort_keys=True)
            out.write("\n")
        os.chmod(temp, 0o600)
        os.replace(temp, path)
    except BaseException:
        Path(temp).unlink(missing_ok=True)
        raise


def fresh(state: dict, findings: list) -> tuple[list[dict], dict[str, list[str]]]:
    """Valid findings not surfaced before (and not repeated within this run), plus the problems of invalid ones."""
    out: list[dict] = []
    invalid: dict[str, list[str]] = {}
    seen = set(state["surfaced"])
    for index, finding in enumerate(findings):
        errors = problems(finding)
        if errors:
            title = _text(finding.get("title")) if isinstance(finding, dict) else None
            invalid[title or f"finding {index + 1}"] = errors
            continue
        key = finding_key(finding)
        if key in seen:
            continue
        seen.add(key)
        out.append({**finding, "key": key})
    return out, invalid


def record(state: dict, findings: list, checked: dict[str, str], today: str) -> dict:
    for finding in findings:
        if isinstance(finding, dict) and not problems(finding):
            state["surfaced"].setdefault(
                finding_key(finding), {"date": today, "title": finding["title"], "artist": finding["artist"]}
            )
    state["sources"].update(checked)
    return state


def pending(sources: dict[str, str], artists: list[str], since: str) -> list[str]:
    """Owned sources whose last check is missing or before `since` (ISO dates compare as text)."""
    return [artist for artist in artists if sources.get(artist, "") < since]


def _checked(values: list[str]) -> dict[str, str]:
    out: dict[str, str] = {}
    for value in values:
        source, _, when = value.partition("=")
        if not source.strip() or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", when.strip()):
            raise SystemExit(f"--checked wants <source>=<YYYY-MM-DD>, got {value!r}")
        out[source.strip().lower()] = when.strip()
    return out


def _findings(path: Path) -> list:
    try:
        value = json.loads(path.read_text())
    except (OSError, ValueError) as error:
        raise SystemExit(f"cannot read findings: {error}") from error
    if not isinstance(value, list):
        raise SystemExit("findings must be a JSON list")
    return value


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("owned").add_argument("assets_local", type=Path)
    fresh_cmd = sub.add_parser("fresh")
    fresh_cmd.add_argument("state", type=Path)
    fresh_cmd.add_argument("findings", type=Path)
    record_cmd = sub.add_parser("record")
    record_cmd.add_argument("state", type=Path)
    record_cmd.add_argument("findings", type=Path)
    record_cmd.add_argument("--checked", action="append", default=[], help="<source>=<YYYY-MM-DD>")
    record_cmd.add_argument("--today", default=datetime.now(timezone.utc).date().isoformat())
    last_cmd = sub.add_parser("last")
    last_cmd.add_argument("state", type=Path)
    last_cmd.add_argument("source", nargs="?")
    pending_cmd = sub.add_parser("pending")
    pending_cmd.add_argument("assets_local", type=Path)
    pending_cmd.add_argument("state", type=Path)
    pending_cmd.add_argument("--since", default=datetime.now(timezone.utc).date().isoformat())
    args = parser.parse_args(argv)

    if args.command == "pending":
        for source in pending(load_state(args.state)["sources"], list(owned(args.assets_local)), args.since):
            print(source)
        return 0
    if args.command == "owned":
        print(json.dumps(owned(args.assets_local), indent=2))
        return 0
    state = load_state(args.state)
    if args.command == "last":
        if args.source:
            print(state["sources"].get(args.source.lower(), ""))
        else:
            print(json.dumps(state["sources"], indent=2, sort_keys=True))
        return 0
    findings = _findings(args.findings)
    if args.command == "fresh":
        new, invalid = fresh(state, findings)
        for title, errors in invalid.items():
            print(f"not a card: {title}: {'; '.join(errors)}", file=sys.stderr)
        print(json.dumps(new, indent=2))
        return 1 if invalid else 0
    save_state(args.state, record(state, findings, _checked(args.checked), args.today))
    return 0


if __name__ == "__main__":
    sys.exit(main())
