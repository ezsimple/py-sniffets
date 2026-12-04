"""Create MinoWord table

Revision ID: c41a9e2f7b3d
Revises: 3d6629a120c3
Create Date: 2026-12-04

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c41a9e2f7b3d'
down_revision: Union[str, None] = '3d6629a120c3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('MinoWord',
    sa.Column('word', sa.String(length=64), nullable=False),
    sa.Column('level', sa.SmallInteger(), server_default='0', nullable=False),
    sa.Column('phonetic', sa.String(length=128), nullable=True),
    sa.Column('audio_url', sa.Text(), nullable=True),
    sa.Column('def_en', sa.Text(), nullable=True),
    sa.Column('meaning_ko', sa.Text(), nullable=True),
    sa.Column('reg_date', sa.DateTime(), server_default=sa.text('now()'), nullable=True),
    sa.PrimaryKeyConstraint('word')
    )


def downgrade() -> None:
    op.drop_table('MinoWord')
