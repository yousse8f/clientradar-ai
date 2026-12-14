"""Keep committed batch progress across bounded worker invocations."""
from alembic import op
import sqlalchemy as sa

revision = "002"
down_revision = "001"


def upgrade():
    op.add_column("jobs", sa.Column("cursor", sa.JSON(), nullable=True))


def downgrade():
    op.drop_column("jobs", "cursor")
