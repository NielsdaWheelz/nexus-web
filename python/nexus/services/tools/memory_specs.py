from llm_tools import PromptDocument, ToolEffect, ToolId, ToolLimits, ToolSpec

from nexus.schemas import memory as m


def _spec[I, O](
    name: str,
    summary: str,
    instructions: str,
    request: type[I],
    result: type[O],
    input_bytes: int = 4096,
    output_bytes: int = 65536,
) -> ToolSpec[I, O, m.MemoryToolFailure]:
    return ToolSpec(
        id=ToolId(f"memory.{name}"),
        summary=summary,
        documentation=PromptDocument(instructions),
        input_type=request,
        success_type=result,
        error_type=m.MemoryToolFailure,
        effect=ToolEffect.Write if name == "save_note" else ToolEffect.Read,
        limits=ToolLimits(input_bytes, output_bytes, 0, 20.0),
    )


MEMORY_VIEW_SPEC = _spec(
    "view",
    "Read root topics, recent exchanges and coverage.",
    "One view gives the complete orientation. Backlog counts cannot establish capture freshness.",
    m.ViewInput,
    m.ViewResult,
)
MEMORY_ZOOM_SPEC = _spec(
    "zoom",
    "Inspect a topic or episode.",
    "Set topic_id for children or episodes, or episode_id for event refs. Use null for the "
    "other selector. Start at offset 0 and continue at next_offset when present.",
    m.ZoomInput,
    m.ZoomResult,
    output_bytes=81920,  # 64k wire page plus omitted_bytes=0 on each topic or episode
)
MEMORY_SEARCH_SPEC = _spec(
    "search",
    "Run one read-only SQLite SELECT over archived history.",
    "Query conversation, record, episode, topic, topic_episode, record_fts(text) or "
    "episode_fts(summary). Join FTS rowid to record.rowid or episode.id. Open record ids "
    "to verify sources. Narrow the query if truncated.",
    m.SearchInput,
    m.SearchResult,
    input_bytes=6 * 16384 + 64,  # worst-case JSON escaping plus the ParsedJson envelope
)
MEMORY_OPEN_SPEC = _spec(
    "open",
    "Open originals or nearby speech.",
    "Choose one of ids (1-20 record UUIDs), event (event_ref UUID for all parts), "
    "episode_id or around (record UUID for two spoken neighbors each way). Set others "
    "to null. Start at offset 0 and continue at next_offset when present.",
    m.OpenInput,
    m.OpenResult,
)
MEMORY_SAVE_NOTE_SPEC = _spec(
    "save_note",
    "Save a durable conclusion and its reasons.",
    "The host supplies identity. Use up to 8000 UTF-8 bytes. Preserve attribution and uncertainty. "
    "Omit secrets and re-saved recall. Report success only with a receipt.",
    m.NoteInput,
    m.NoteReceipt,
    input_bytes=6 * 8000 + 64,
)
MEMORY_READ_SPECS = (MEMORY_SEARCH_SPEC, MEMORY_OPEN_SPEC, MEMORY_VIEW_SPEC, MEMORY_ZOOM_SPEC)
