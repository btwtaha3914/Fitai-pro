import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB
from alembic import op

revision="013_billing"
down_revision="012_business"


def col(name,kind=sa.String,**kw):
    return sa.Column(name,kind,nullable=False,**kw)


def uid(**kw):
    return sa.Column("user_id",sa.Integer,sa.ForeignKey("users.id",ondelete="CASCADE"),nullable=False,**kw)


def upgrade():
    op.create_table("billing_accounts",uid(primary_key=True),col("mode"),col("state"),col("tier"),col("cycle"),
        col("price",sa.Integer),sa.Column("due",sa.DateTime(timezone=True),index=True),col("revision",sa.Integer),
        sa.Column("customer",sa.String,unique=True),sa.Column("subscription",sa.String,unique=True),col("options",JSONB))
    op.create_table("billing_invoices",col("id",primary_key=True),uid(index=True),col("mode"),col("tier"),col("cycle"),
        col("amount",sa.Integer),col("refunded",sa.Integer),col("state"),col("issued",sa.DateTime(timezone=True),index=True),col("details",JSONB))
    op.create_table("billing_discounts",col("code",primary_key=True),col("percent",sa.Integer),col("tier"),col("expires",sa.DateTime(timezone=True)),col("active",sa.Boolean))
    op.create_table("billing_notices",col("id",primary_key=True),col("kind"),col("created",sa.DateTime(timezone=True),server_default=sa.func.now()))


def downgrade():
    for table in ("billing_notices","billing_discounts","billing_invoices","billing_accounts"):
        op.drop_table(table)
