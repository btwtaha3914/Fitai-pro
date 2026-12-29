from alembic import op

revision = "009_roles"
down_revision = "008_management"


def change(values):
    op.drop_constraint("users_role_check", "users", type_="check")
    op.create_check_constraint("users_role_check", "users", "role in " + values)


def upgrade():
    change("('user','admin','platform','content','fitness','nutrition','ai','support','finance','moderator')")


def downgrade():
    # PostgreSQL rejects downgrade while specialist roles remain assigned.
    change("('user','admin')")
