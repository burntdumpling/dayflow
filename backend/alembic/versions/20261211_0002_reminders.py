"""Store reminder instants for planned entries."""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import ARRAY

revision = "0002"
down_revision = "0001"

def upgrade():
    op.add_column("entries", sa.Column("reminders", ARRAY(sa.DateTime(timezone=True)), nullable=False, server_default="{}"))

def downgrade():
    op.drop_column("entries", "reminders")
