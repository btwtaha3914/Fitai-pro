from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision="010_memberships"
down_revision="009_roles"


def upgrade():
    op.create_table("plan_versions",sa.Column("tier",sa.String,primary_key=True),
        sa.Column("revision",sa.Integer,primary_key=True),sa.Column("config",JSONB,nullable=False))
    op.create_table("memberships",sa.Column("user_id",sa.Integer,sa.ForeignKey("users.id",ondelete="CASCADE"),primary_key=True),
        sa.Column("tier",sa.String,nullable=False),sa.Column("source",sa.String,nullable=False),
        sa.Column("expires",sa.DateTime(timezone=True)),sa.Column("tried",sa.Boolean,nullable=False),
        sa.Column("revision",sa.Integer,nullable=False))
    op.create_table("daily_usage",sa.Column("user_id",sa.Integer,sa.ForeignKey("users.id",ondelete="CASCADE"),primary_key=True),
        sa.Column("day",sa.String,primary_key=True),sa.Column("kind",sa.String,primary_key=True),
        sa.Column("used",sa.Integer,nullable=False))


def downgrade():
    for table in ("daily_usage","memberships","plan_versions"):
        op.drop_table(table)
