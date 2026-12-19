"""ambulance_verification_status

Add verification_status column to ambulances so admin can approve or reject
self-registered ambulance units.

Revision ID: c3e1a9b7d204
Revises: 9f2c1a5d4b8e
Create Date: 2026-12-19 12:20:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c3e1a9b7d204"
down_revision: str | Sequence[str] | None = "9f2c1a5d4b8e"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Add ambulance verification_status column."""
    op.add_column(
        "ambulances",
        sa.Column(
            "verification_status",
            sa.String(length=50),
            nullable=False,
            server_default="APPROVED",
        ),
    )


def downgrade() -> None:
    """Drop ambulance verification_status column."""
    op.drop_column("ambulances", "verification_status")
