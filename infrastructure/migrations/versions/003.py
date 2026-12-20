"""Optional structured professional information for each existing owner."""
from alembic import op
import sqlalchemy as sa

revision = "003"
down_revision = "002"


def upgrade():
    op.add_column("profiles", sa.Column("details", sa.JSON(), nullable=True))


def downgrade():
    op.drop_column("profiles", "details")
