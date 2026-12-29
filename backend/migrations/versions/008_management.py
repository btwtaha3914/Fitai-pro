import sqlalchemy as sa
from alembic import op

revision = "008_management"
down_revision = "007_progress"


def upgrade():
    op.add_column("users",sa.Column("suspended",sa.Boolean,nullable=False,server_default=sa.false()))
    op.create_table("editorial",sa.Column("key",sa.String(80),primary_key=True),
        sa.Column("kind",sa.String(20),nullable=False,index=True),
        sa.Column("revision",sa.Integer,nullable=False),
        sa.Column("published",sa.Boolean,nullable=False),
        sa.Column("body",sa.JSON,nullable=False))
    op.create_table("admin_events",sa.Column("id",sa.Integer,primary_key=True),
        sa.Column("actor",sa.Integer,sa.ForeignKey("users.id",ondelete="SET NULL")),
        sa.Column("operation",sa.String(120),nullable=False),
        sa.Column("created",sa.DateTime(timezone=True),nullable=False,server_default=sa.func.now(),index=True))
    op.create_index("ix_completion_finish","completions",["finished"])


def downgrade():
    op.drop_index("ix_completion_finish",table_name="completions")
    op.drop_table("admin_events")
    op.drop_table("editorial")
    op.drop_column("users","suspended")
