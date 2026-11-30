"""Column order shared by complete collection indexes and offline ranks."""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal

type Direction = Literal["asc", "desc"]


@dataclass(frozen=True, slots=True)
class SortKey:
    column: str
    direction: Direction


def order_by_sql(plan: Sequence[SortKey], *, alias: str) -> str:
    return ", ".join(f"{alias}.{key.column} {key.direction.upper()}" for key in plan)
