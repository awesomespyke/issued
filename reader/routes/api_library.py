"""Library management and shelf API routes."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request

from server.config import get_config
from server.database import db_connection
from server.scanner import LibraryUnavailableError, scan_library
from .. import repo
from ._common import url_path

router = APIRouter(tags=["reader"])


@router.get("/api/read")
def api_read(request: Request):
    """Return Issued's reader-facing library choices for the unified Read shelf."""
    show_explicit = (
        request.cookies.get("issued-show-explicit", "true").lower() != "false"
    )

    with db_connection() as conn:
        entries = repo.get_library_entries(
            conn,
            show_explicit=show_explicit,
        )

    shelf = []

    for entry in entries:
        uuid = entry["uuid"]

        if entry["entry_type"] == "series":
            entry_type = "series"
            target_url = url_path(
                request,
                "browse_metadata_series",
                series_name=entry["series"],
            )
        else:
            entry_type = "publication"
            target_url = url_path(
                request,
                "reader_view",
                comic_uuid=uuid,
            )

        shelf.append({
            "type": entry_type,
            "title": (
                entry.get("title")
                or entry.get("filename")
                or "Untitled"
            ),
            "cover_url": url_path(
                request,
                "get_thumbnail",
                comic_uuid=uuid,
            ),
            "target_url": target_url,
        })

    return shelf


@router.get("/api/reading-shelf")
def api_reading_shelf(request: Request, uuids: str = ""):
    """Resolve browser-local reading UUIDs without consulting shared progress."""
    requested = list(dict.fromkeys(
        value.strip() for value in uuids.split(",") if value.strip()
    ))
    if len(requested) > 50:
        raise HTTPException(status_code=400, detail="Too many comics requested")
    if not requested:
        return []

    show_explicit = (
        request.cookies.get("issued-show-explicit", "true").lower() != "false"
    )
    placeholders = ",".join("?" for _ in requested)
    visibility = "1 = 1" if show_explicit else "COALESCE(m.age_rating, '') != 'X18+'"

    with db_connection() as conn:
        rows = conn.execute(
            f"""SELECT c.uuid, c.filename, c.page_count,
                       m.title, m.issue_number
                FROM comics c
                LEFT JOIN metadata m ON m.comic_id = c.id
                WHERE c.uuid IN ({placeholders}) AND {visibility}""",
            requested,
        ).fetchall()

    by_uuid = {row["uuid"]: dict(row) for row in rows}
    return [
        {
            "uuid": uuid,
            "title": by_uuid[uuid]["title"] or by_uuid[uuid]["filename"],
            "issue_number": by_uuid[uuid]["issue_number"],
            "page_count": by_uuid[uuid]["page_count"],
            "cover_url": url_path(
                request, "get_thumbnail", comic_uuid=uuid
            ),
            "target_url": url_path(
                request, "reader_view", comic_uuid=uuid
            ),
        }
        for uuid in requested if uuid in by_uuid
    ]

@router.post("/api/library/scan")
def api_library_scan():
    """Trigger a manual library scan and return scan stats."""
    try:
        stats = scan_library(get_config())
    except LibraryUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Scan failed: {exc}") from exc
    return {"ok": True, "stats": stats}


@router.get("/api/currently-reading")
def api_currently_reading(request: Request):
    """Return unfinished comics for SpykeSpace's Currently Reading shelf."""
    show_explicit = (
        request.cookies.get("issued-show-explicit", "true").lower() != "false"
    )

    with db_connection() as conn:
        comics = repo.get_continue_reading_comics(
            conn,
            limit=12,
            show_explicit=show_explicit,
        )

    return [
        {
            "type": "publication",
            "title": comic.get("filename") or "Untitled",
            "source": "issued",
            "cover_url": url_path(
                request,
                "get_thumbnail",
                comic_uuid=comic["uuid"],
            ),
            "target_url": url_path(
                request,
                "reader_view",
                comic_uuid=comic["uuid"],
            ),
            "progress": {
                "current": comic.get("current_page"),
                "total": comic.get("page_count"),
            },
        }
        for comic in comics
    ]
