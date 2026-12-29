from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision="011_videos"
down_revision="010_memberships"


def exercise():
    return sa.Column("exercise",sa.Integer,sa.ForeignKey("exercises.id",ondelete="CASCADE"),primary_key=True)


def upgrade():
    op.create_table("video_editions",exercise(),sa.Column("revision",sa.Integer,primary_key=True),
        sa.Column("clips",JSONB,nullable=False),
        sa.Column("created",sa.DateTime(timezone=True),server_default=sa.func.now(),nullable=False))
    op.create_table("video_counts",exercise(),sa.Column("key",sa.String,primary_key=True),
        *[sa.Column(k,sa.Integer,nullable=False,server_default="0") for k in ("plays","ends","errors")])


def downgrade():
    op.drop_table("video_counts")
    op.drop_table("video_editions")
