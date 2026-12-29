"""Add outbox lease fencing columns (lease_token, lease_expires_at) to background_jobs.

Revision ID: 20261229_0002
Revises: 20261228_0001
Create Date: 2026-12-29 22:25:00
"""

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa

revision: str = "20261229_0002"
down_revision: str | Sequence[str] | None = "20261228_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("background_jobs", sa.Column("lease_token", sa.UUID(), nullable=True))
    op.add_column("background_jobs", sa.Column("lease_expires_at", sa.DateTime(timezone=True), nullable=True))
    op.create_index(
        "ix_background_jobs_processing_lease_expires",
        "background_jobs",
        ["lease_expires_at"],
        unique=False,
        postgresql_where=sa.text("status = 'processing'"),
    )


def downgrade() -> None:
    op.drop_index(
        "ix_background_jobs_processing_lease_expires",
        table_name="background_jobs",
        postgresql_where=sa.text("status = 'processing'"),
    )
    op.drop_column("background_jobs", "lease_expires_at")
    op.drop_column("background_jobs", "lease_token")
