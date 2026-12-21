"""Initial PitchPulse schema

Revision ID: 0001_initial
Revises: 
Create Date: 2026-12-21
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0001_initial"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.create_table(
        "matches",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("venue", sa.String(length=200), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("current_game_id", sa.String(length=64), nullable=False),
        sa.Column("game_number", sa.Integer(), nullable=False),
        sa.Column("team_a", sa.String(length=80), nullable=False),
        sa.Column("team_a_short", sa.String(length=12), nullable=False),
        sa.Column("team_b", sa.String(length=80), nullable=False),
        sa.Column("team_b_short", sa.String(length=12), nullable=False),
        sa.Column("innings", sa.Integer(), nullable=False),
        sa.Column("batting_team", sa.String(length=12), nullable=False),
        sa.Column("bowling_team", sa.String(length=12), nullable=False),
        sa.Column("runs", sa.Integer(), nullable=False),
        sa.Column("wickets", sa.Integer(), nullable=False),
        sa.Column("legal_balls", sa.Integer(), nullable=False),
        sa.Column("target", sa.Integer(), nullable=True),
        sa.Column("last_seq", sa.Integer(), nullable=False),
        sa.Column("overs_per_innings", sa.Integer(), nullable=False),
        sa.Column("result_text", sa.String(length=255), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_table(
        "balls",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("game_id", sa.String(length=64), nullable=False),
        sa.Column("seq", sa.Integer(), nullable=False),
        sa.Column("innings", sa.Integer(), nullable=False),
        sa.Column("over_num", sa.Integer(), nullable=False),
        sa.Column("ball_in_over", sa.Integer(), nullable=False),
        sa.Column("batting_team", sa.String(length=12), nullable=False),
        sa.Column("batter_name", sa.String(length=100), nullable=False),
        sa.Column("non_striker_name", sa.String(length=100), nullable=False),
        sa.Column("bowler_name", sa.String(length=100), nullable=False),
        sa.Column("batter_runs", sa.Integer(), nullable=False),
        sa.Column("extras", sa.Integer(), nullable=False),
        sa.Column("total_runs", sa.Integer(), nullable=False),
        sa.Column("extra_type", sa.String(length=20), nullable=False),
        sa.Column("is_wicket", sa.Boolean(), nullable=False),
        sa.Column("wicket_type", sa.String(length=40), nullable=True),
        sa.Column("dismissed_batter", sa.String(length=100), nullable=True),
        sa.Column("is_legal", sa.Boolean(), nullable=False),
        sa.Column("score_runs", sa.Integer(), nullable=False),
        sa.Column("score_wickets", sa.Integer(), nullable=False),
        sa.Column("score_legal_balls", sa.Integer(), nullable=False),
        sa.Column("factual_label", sa.String(length=255), nullable=False),
        sa.Column("commentary", sa.Text(), nullable=True),
        sa.Column("trajectory", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["match_id"], ["matches.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("match_id", "seq", name="uq_ball_match_seq"),
    )
    op.create_index("ix_balls_match_id", "balls", ["match_id"], unique=False)
    op.create_index("ix_balls_game_id", "balls", ["game_id"], unique=False)
    op.create_index("ix_balls_seq", "balls", ["seq"], unique=False)

    op.create_table(
        "predictions",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("game_id", sa.String(length=64), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("innings", sa.Integer(), nullable=False),
        sa.Column("over_num", sa.Integer(), nullable=False),
        sa.Column("bucket", sa.String(length=10), nullable=False),
        sa.Column("actual_runs", sa.Integer(), nullable=True),
        sa.Column("points", sa.Integer(), nullable=True),
        sa.Column("is_scored", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("scored_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["match_id"], ["matches.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("match_id", "game_id", "user_id", "innings", "over_num", name="uq_prediction_user_over"),
    )
    op.create_index("ix_predictions_match_id", "predictions", ["match_id"], unique=False)
    op.create_index("ix_predictions_game_id", "predictions", ["game_id"], unique=False)
    op.create_index("ix_predictions_user_id", "predictions", ["user_id"], unique=False)

    op.create_table(
        "chat_messages",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("user_name", sa.String(length=120), nullable=False),
        sa.Column("text", sa.String(length=500), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["match_id"], ["matches.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_chat_messages_match_id", "chat_messages", ["match_id"], unique=False)

    op.create_table(
        "innings_highlights",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("match_id", sa.String(length=64), nullable=False),
        sa.Column("game_id", sa.String(length=64), nullable=False),
        sa.Column("innings", sa.Integer(), nullable=False),
        sa.Column("highlights", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["match_id"], ["matches.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("match_id", "game_id", "innings", name="uq_highlight_innings"),
    )
    op.create_index("ix_innings_highlights_match_id", "innings_highlights", ["match_id"], unique=False)
    op.create_index("ix_innings_highlights_game_id", "innings_highlights", ["game_id"], unique=False)


def downgrade() -> None:
    op.drop_table("innings_highlights")
    op.drop_table("chat_messages")
    op.drop_table("predictions")
    op.drop_table("balls")
    op.drop_table("matches")
    op.drop_table("users")
