from alembic import op
import sqlalchemy as sa

revision = "007_progress"
down_revision = "006_meals"


def owner(primary=False):
    return sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, primary_key=primary, index=not primary)


def stamp():
    return sa.Column("created", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now())


def upgrade():
    op.create_table("measurements", sa.Column("id",sa.Integer,primary_key=True),owner(),
                    sa.Column("day",sa.Date,nullable=False),sa.Column("metric",sa.String(20),nullable=False),
                    sa.Column("value",sa.Float,nullable=False),
                    sa.UniqueConstraint("user_id","day","metric",name="one_metric_per_day"))
    op.create_table("community_entries",sa.Column("id",sa.Integer,primary_key=True), owner(),
                    sa.Column("parent",sa.Integer,sa.ForeignKey("community_entries.id",ondelete="CASCADE"),index=True),
                    sa.Column("content",sa.String(600),nullable=False),sa.Column("badge",sa.String(40)),
                    sa.Column("hidden",sa.Boolean,nullable=False,server_default=sa.false()),stamp())
    for name in ["community_likes","community_reports"]:
        fields=[] if name=="community_likes" else [sa.Column("reason",sa.String(40),nullable=False),sa.Column("closed",sa.Boolean,nullable=False,server_default=sa.false())]
        op.create_table(name,owner(True),sa.Column("entry",sa.Integer,sa.ForeignKey("community_entries.id",ondelete="CASCADE"),primary_key=True),stamp(),*fields)


def downgrade():
    for name in ["community_reports","community_likes","community_entries","measurements"]:
        op.drop_table(name)
