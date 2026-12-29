import sqlalchemy as sa
from alembic import op

revision = "003_account_features"
down_revision = "002_training"


def upgrade():
    op.add_column("users", sa.Column("recovery_hash", sa.String(64)))
    op.add_column("training", sa.Column("preferences", sa.JSON, nullable=False, server_default="{}"))
    op.create_table("nutrition",
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("day", sa.Date, primary_key=True),
        sa.Column("glasses", sa.Integer, nullable=False),
        sa.Column("meals", sa.JSON, nullable=False))


def downgrade():
    op.drop_table("nutrition")
    op.drop_column("training", "preferences")
    op.drop_column("users", "recovery_hash")
