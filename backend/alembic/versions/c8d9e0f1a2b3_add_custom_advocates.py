"""add custom_advocates json column to cases

Revision ID: c8d9e0f1a2b3
Revises: b578f32f002f
Create Date: 2026-12-21 23:55:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c8d9e0f1a2b3'
down_revision: Union[str, Sequence[str], None] = 'b578f32f002f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add nullable custom_advocates JSON column to cases table."""
    with op.batch_alter_table('cases', schema=None) as batch_op:
        batch_op.add_column(sa.Column('custom_advocates', sa.JSON(), nullable=True))


def downgrade() -> None:
    """Remove custom_advocates column from cases table."""
    with op.batch_alter_table('cases', schema=None) as batch_op:
        batch_op.drop_column('custom_advocates')
