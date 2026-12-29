from alembic import context
from app.db import Base, engine


def migrate(conn):
    context.configure(connection=conn, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()


existing = context.config.attributes.get("connection")
if existing is not None:
    migrate(existing)
else:
    with engine.connect() as conn:
        migrate(conn)
