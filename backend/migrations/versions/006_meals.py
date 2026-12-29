from alembic import op
import sqlalchemy as sa

revision = "006_meals"
down_revision = "005_coach"


def upgrade():
    op.create_table("meal_boards",
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("board", sa.JSON, nullable=False))


def downgrade():
    op.drop_table("meal_boards")
