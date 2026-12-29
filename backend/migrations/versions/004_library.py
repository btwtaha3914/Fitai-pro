import gzip
import json
from pathlib import Path
import sqlalchemy as sa
from alembic import op

revision = "004_library"
down_revision = "003_account_features"


def upgrade():
    table = op.create_table("exercises",
        sa.Column("id", sa.Integer, primary_key=True),
        *(sa.Column(k, sa.String, nullable=False) for k in
          ("name", "primary", "secondary", "equipment", "difficulty", "category")),
        sa.Column("details", sa.JSON, nullable=False),
        sa.Column("archived", sa.Boolean, nullable=False),
        sa.Column("revision", sa.Integer, nullable=False))
    for k in ("name", "primary", "category"):
        op.create_index("ix_exercises_"+k,"exercises",[k])
    with gzip.open(Path(__file__).parents[1]/"library004.json.gz") as f:
        op.bulk_insert(table,json.load(f))
    op.execute("SELECT setval(pg_get_serial_sequence('exercises','id'), (SELECT max(id) FROM exercises))")


def downgrade():
    op.drop_table("exercises")
