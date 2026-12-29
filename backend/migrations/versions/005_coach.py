from alembic import op
import sqlalchemy as sa

revision = "005_coach"
down_revision = "004_library"


def upgrade():
    op.create_table("conversations",
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("messages", sa.JSON, nullable=False))


def downgrade():
    op.drop_table("conversations")
