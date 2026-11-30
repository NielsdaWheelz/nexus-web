"""The response envelope for genuinely paged collections."""

from nexus.schemas.closed import Closed


class CollectionPage[T](Closed):
    """One page in list order; ``next_cursor`` is null exactly at the end."""

    items: list[T]
    next_cursor: str | None
