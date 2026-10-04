"""Add EPUB reading location to metadata

Revision ID: 0005
Revises: 0004
Create Date: 2026-10-03
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | None = None
depends_on: str | None = None


def _column_exists(table: str, column: str) -> bool:
    conn = op.get_bind()
    rows = conn.execute(sa.text(f"PRAGMA table_info({table})"))
    return any(row[1] == column for row in rows)


def upgrade() -> None:
    if not _column_exists("metadata", "epub_location"):
        op.add_column(
            "metadata",
            sa.Column("epub_location", sa.String(), nullable=True),
        )


def downgrade() -> None:
    if _column_exists("metadata", "epub_location"):
        op.drop_column("metadata", "epub_location")
