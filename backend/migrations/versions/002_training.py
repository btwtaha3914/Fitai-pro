import sqlalchemy as sa
from alembic import op

revision = "002_training"
down_revision = "001_accounts"


def owner():
    return sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)


def upgrade():
    op.create_table("training", owner(), sa.PrimaryKeyConstraint("user_id"),
        sa.Column("plan", sa.JSON, nullable=False),
        sa.Column("goal", sa.String(80), nullable=False),
        sa.Column("days", sa.Integer, nullable=False))
    op.create_table("completions", sa.Column("id", sa.Integer, primary_key=True), owner(),
        sa.Column("plan", sa.JSON, nullable=False),
        sa.Column("seconds", sa.Integer, nullable=False),
        sa.Column("finished", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False))
    op.create_index("ix_completions_user_id", "completions", ["user_id"])


def downgrade():
    op.drop_table("completions")
    op.drop_table("training")
