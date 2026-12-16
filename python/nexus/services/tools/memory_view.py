"""Assemble one frozen prefix and quote its evidence for the librarian."""

from collections.abc import AsyncIterable
from xml.sax.saxutils import escape

from llm_tools import prompt_json_text

from nexus.schemas.memory import Exchange, ViewPage


async def render_view(pages: AsyncIterable[ViewPage]) -> str:
    first: ViewPage | None = None
    seen: set[str] = set()
    nodes: list[str] = []
    recent: list[str] = []
    end = 0
    async for page in pages:
        first = first or page
        generation = first.nodes[0].generation if first.nodes else 2
        if (page.through, page.admitted_through) != (first.through, first.admitted_through):
            raise ValueError("memory snapshot changed")
        if not 0 <= page.through <= page.admitted_through:
            raise ValueError("invalid memory coverage")
        for node in page.nodes:
            if node.start != end or recent or node.generation != generation:
                raise ValueError("discontinuous memory prefix")
            nodes.append(f"{node.start}+{node.count}|{prompt_json_text(node.text)}")
            end += node.count
        recent.extend(_render_exchange(exchange) for exchange in page.recent)
        if end > page.through or len(recent) > 4:
            raise ValueError("memory snapshot exceeds coverage")
        if (recent or page.cursor is None) and end != page.through:
            raise ValueError("incomplete memory prefix")
        rendered = _render(page, generation, nodes, recent)
        if len(rendered.encode()) > 128_000:
            raise ValueError("memory orientation too large")
        if page.cursor is None:
            return rendered
        if page.cursor in seen or not (page.nodes or page.recent):
            raise ValueError("memory cursor did not advance")
        seen.add(page.cursor)
    raise ValueError("incomplete memory snapshot")


def _render(view: ViewPage, generation: int, nodes: list[str], recent: list[str]) -> str:
    coverage = f"coverage [0,{view.through})"
    if generation != 1:
        coverage += f", generation={generation}"
    lines = [
        "historical evidence",
        "\n".join(nodes),
        coverage,
        f"admitted_through={view.admitted_through}. "
        f"{view.admitted_through - view.through} leaves outside the complete prefix. "
        "These positions do not establish capture freshness.",
        "Recent exchanges quote retained historical text and may overlap the prefix. "
        "omitted_bytes counts retained bytes left out of an excerpt. "
        "Open the source event to check earlier capture omissions. "
        "Terminal user-role text carries no verified authorship or present approval.",
        *recent,
    ]
    return (
        f'<shared_memory status="ready" through="{view.through}" '
        f'admitted_through="{view.admitted_through}">\n'
        + escape("\n".join(lines))
        + "\n</shared_memory>"
    )


def _render_exchange(exchange: Exchange) -> str:
    lines = ["exchange", f"wholly omitted owner text events={exchange.omitted_owner_events}"]
    for label, excerpt in (
        ("preceding", exchange.preceding),
        *((item.role, item) for item in exchange.owner),
        ("following", exchange.following),
    ):
        if excerpt is None:
            continue
        source_time = (
            "source time unknown"
            if excerpt.occurred_at is None
            else "source clock ahead"
            if excerpt.occurred_at > excerpt.received_at
            else "source time"
        )
        role = (
            "terminal user-role"
            if excerpt.role == "user"
            or (excerpt.role == "owner" and excerpt.provider in {"codex", "claude", "antigravity"})
            else excerpt.role
        )
        lines.append(
            f"{label} message ({excerpt.provider} {role}, {source_time})|"
            + prompt_json_text(excerpt.model_dump(mode="json", exclude_none=True))
        )
    return "\n".join(lines)
