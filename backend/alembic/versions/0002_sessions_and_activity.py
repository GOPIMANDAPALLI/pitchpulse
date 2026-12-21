"""Add user_sessions and login_activity tables

Revision ID: 0002_sessions_and_activity
Revises: 0001_initial
Create Date: 2026-12-21
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0002_sessions_and_activity"
down_revision: Union[str, None] = "0001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "user_sessions",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_user_sessions_user_id", "user_sessions", ["user_id"], unique=False)

    op.create_table(
        "login_activity",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=True),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("event_type", sa.String(length=32), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_login_activity_user_id", "login_activity", ["user_id"], unique=False)
    op.create_index("ix_login_activity_email", "login_activity", ["email"], unique=False)
    op.create_index("ix_login_activity_event_type", "login_activity", ["event_type"], unique=False)
    op.create_index("ix_login_activity_created_at", "login_activity", ["created_at"], unique=False)


def downgrade() -> None:
    op.drop_table("login_activity")
    op.drop_table("user_sessions")
