"""Record board presence without deleting archived CRM records."""
from alembic import op
import sqlalchemy as sa

revision = "004"
down_revision = "003"


def upgrade():
    op.add_column("opportunities", sa.Column("seen", sa.Text(), nullable=True))
    op.add_column("opportunities", sa.Column("listed", sa.Integer(), nullable=True))


def downgrade():
    op.drop_column("opportunities", "listed")
    op.drop_column("opportunities", "seen")
