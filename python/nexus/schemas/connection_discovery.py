"""ConnectionDiscovery scan wire shapes; the scan state is the job row, projected."""

from typing import Literal

from nexus.schemas.closed import Closed


class ConnectionDiscoveryScanRequest(Closed):
    ref: str


class ConnectionDiscoveryScanOut(Closed):
    status: Literal["idle", "pending", "running", "held", "failed"]
    outcome: Literal["ok", "skipped", "terminal_failed"] | None
