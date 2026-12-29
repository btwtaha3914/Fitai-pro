import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB
from alembic import op

revision="012_business"
down_revision="011_videos"


def ident():
    return sa.Column("id",sa.Integer,primary_key=True)


def club():
    return sa.Column("club",sa.Integer,sa.ForeignKey("clubs.id",ondelete="CASCADE"),nullable=False,index=True)


def upgrade():
    op.create_table("clubs",ident(),
        sa.Column("owner",sa.Integer,sa.ForeignKey("users.id",ondelete="CASCADE"),nullable=False,unique=True),
        sa.Column("brand",JSONB,nullable=False))
    op.create_table("club_seats",ident(),club(),
        sa.Column("email",sa.String,nullable=False),sa.Column("role",sa.String,nullable=False),
        sa.Column("member",sa.Integer,sa.ForeignKey("users.id",ondelete="CASCADE"),index=True),
        sa.Column("code",sa.String,unique=True),sa.Column("expires",sa.DateTime(timezone=True),nullable=False),
        sa.Column("joined",sa.DateTime(timezone=True)),sa.Column("share",sa.Boolean,nullable=False),
        sa.Column("active",sa.Boolean,nullable=False))
    op.create_table("club_records",ident(),club(),
        sa.Column("seat",sa.Integer,sa.ForeignKey("club_seats.id",ondelete="CASCADE"),index=True),
        sa.Column("author",sa.Integer,sa.ForeignKey("users.id",ondelete="SET NULL")),
        sa.Column("kind",sa.String,nullable=False),sa.Column("body",JSONB,nullable=False),
        sa.Column("created",sa.DateTime(timezone=True),nullable=False,server_default=sa.func.now()))


def downgrade():
    for name in ("club_records","club_seats","clubs"):
        op.drop_table(name)
