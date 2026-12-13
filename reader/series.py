"""Series reading order and continuation rules.

The sequencing policy lives here so folders, reader navigation, and future reading
list contexts can share the same behavior. Feature 02 can replace the temporary
filename ordering without changing those callers.
"""

from __future__ import annotations

import re
from typing import Any

from . import repo


def _natural_key(value: str) -> tuple:
    """Return a deterministic, case-insensitive key where 2 sorts before 10."""
    return tuple(
        (0, int(part)) if part.isdigit() else (1, part.casefold())
        for part in re.split(r"(\d+)", value)
        if part
    )


def _ordered(rows: list[dict]) -> list[dict]:
    return sorted(rows, key=lambda row: (_natural_key(row["filename"]), row["uuid"]))


def _issue_number(row: dict) -> int | None:
    """Prefer bibliographic issue metadata, with a filename fallback."""
    metadata_number = row.get("issue_number")
    if metadata_number is not None:
        return int(metadata_number)

    stem = row["filename"].rsplit(".", 1)[0]
    stem = re.sub(r"\(\s*(?:19|20|21)\d{2}\s*\)", "", stem)
    matches = re.findall(r"(?<![\d.])#?0*(\d+)(?![\d.])", stem)
    if len(matches) == 1:
        return int(matches[0])
    return None


def _comic_summary(row: dict | None) -> dict | None:
    if row is None:
        return None
    return {
        "uuid": row["uuid"],
        "filename": row["filename"],
        "title": row.get("title"),
        "issue_number": _issue_number(row),
        "is_completed": bool(row.get("is_completed")),
    }


def _missing_between(current: dict, following: dict | None) -> list[int]:
    if following is None:
        return []
    current_number = _issue_number(current)
    following_number = _issue_number(following)
    if current_number is None or following_number is None:
        return []
    if following_number <= current_number + 1:
        return []
    return list(range(current_number + 1, following_number))


def get_series_navigation(conn, comic_uuid: str) -> dict[str, Any] | None:
    """Return previous/next issue context from embedded Series metadata."""
    result = repo.get_metadata_series_for_comic(conn, comic_uuid)
    if result is None:
        return None
    series_name, comics = result
    try:
        index = next(i for i, comic in enumerate(comics) if comic["uuid"] == comic_uuid)
    except StopIteration:
        return None

    current = comics[index]
    previous = comics[index - 1] if index > 0 else None
    following = comics[index + 1] if index + 1 < len(comics) else None
    return {
        "context": "series",
        "series_name": series_name,
        "position": index + 1,
        "total": len(comics),
        "previous": _comic_summary(previous),
        "next": _comic_summary(following),
        "missing_issues_to_next": _missing_between(current, following),
    }
