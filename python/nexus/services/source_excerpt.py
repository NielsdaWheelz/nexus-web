"""Retained source trees and canonical endpoint proof; shared code owns all clipping."""

import json
import re
import tempfile
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass
from itertools import batched
from typing import Any, BinaryIO, Literal
from uuid import UUID

from lxml.etree import Comment
from lxml.html import Element, HtmlElement, fragment_fromstring
from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.errors import ApiErrorCode, InvalidRequestError
from nexus.schemas.reader_excerpts import FrozenExcerpt
from nexus.services.authored import helper
from nexus.services.authored.process import session_runner
from nexus.services.canonicalize import NativeCanonicalTarget, generate_canonical_text
from nexus.services.html_tree import inner_html, normalize_html5_shape

_BRANCHES = set(
    "p div span section article header footer nav aside main h1 h2 h3 h4 h5 h6 strong em b i u s cite sup sub code pre blockquote a xref ul dl dt dd figure figcaption table thead tbody tfoot tr ol li td th".split()
)


@dataclass(frozen=True)
class SourceExcerptRequest:
    """A media reading id, or the immutable x capture fragment id itself."""

    reading_id: UUID
    fragment_id: UUID
    start: int
    end: int


class SourceExcerptFormatLimit(InvalidRequestError):
    """Exact canonical words exist, but this native shape has no faithful rich view."""

    def __init__(
        self,
        reason: Literal["unsupported_structure", "no_native_text", "incomplete_table"],
    ) -> None:
        super().__init__(
            ApiErrorCode.E_INVALID_REQUEST,
            "This passage contains text that can’t be captured faithfully yet.",
        )
        self.reason = reason


def _html_integer(value: str | None, default: int) -> int:
    parsed = re.match(r"^[\t\n\f\r ]*([+-]?[0-9]+)", value or "")
    return int(parsed[1]) if parsed is not None else default


def direction_text(node: HtmlElement) -> str:
    parts = [node.text or ""]
    for child in node:
        if (
            isinstance(child.tag, str)
            and child.tag.lower() not in ("bdi", "script", "style", "textarea")
            and (child.get("dir") or "").lower() not in ("ltr", "rtl", "auto")
        ):
            parts.append(direction_text(child))
        parts.append(child.tail or "")
    return "".join(parts)


def direction(node: HtmlElement, inherited: str | None) -> str | None:
    value = (node.get("dir") or "").lower()
    if value in ("ltr", "rtl"):
        return value
    if value == "auto":
        for char in direction_text(node):
            strong = unicodedata.bidirectional(char)
            if strong == "L":
                return "ltr"
            if strong in ("R", "AL"):
                return "rtl"
    return inherited


def _tree(html: str) -> tuple[dict[str, Any], set[tuple[int, ...]], set[tuple[int, ...]]]:
    root = fragment_fromstring(html, create_parent=True)
    normalize_html5_shape(root)
    unsupported: set[int] = set()
    incomplete: set[int] = set()

    def children(node: HtmlElement, lang: str | None, flow: str | None) -> list[dict[str, Any]]:
        output: list[dict[str, Any]] = []

        def words(value: str | None) -> None:
            if value:
                output.append({"kind": "text", "text": value})

        words(node.text)
        for child in node:
            if isinstance(child.tag, str):
                output.extend(convert(child, lang, flow))
            words(child.tail)
        return output

    def convert(node: HtmlElement, lang: str | None, flow: str | None) -> list[dict[str, Any]]:
        tag = node.tag.lower().rsplit("}", 1)[-1]
        if (
            tag in ("script", "style", "noscript", "template")
            or "hidden" in node.attrib
            or node.get("aria-hidden") == "true"
        ):
            return []
        if tag in ("svg", "math") and node.text_content().strip():
            words = {"kind": "text", "text": node.text_content()}
            unsupported.add(id(words))
            gap = {
                "kind": "media_gap",
                "media_kind": "svg" if tag == "svg" else "embed",
                "flow": "inline",
            }
            return [
                {"kind": "span", "lang": lang, "dir": flow, "children": [gap, words, dict(gap)]}
            ]
        if tag in ("img", "svg", "iframe", "video", "audio", "object", "embed", "math"):
            return [
                {
                    "kind": "media_gap",
                    "media_kind": "image" if tag == "img" else "svg" if tag == "svg" else "embed",
                    "flow": "inline" if tag in ("img", "svg", "math") else "block",
                }
            ]
        if node.get("data-nexus-document-embed-kind"):
            return [
                {
                    "kind": "figure",
                    "lang": lang,
                    "dir": flow,
                    "children": [{"kind": "media_gap", "media_kind": "embed", "flow": "block"}],
                }
            ]
        if tag in ("br", "hr"):
            return [{"kind": tag}]
        inherited_lang = (
            node.get("lang")
            or node.get("xml:lang")
            or node.get("{http://www.w3.org/XML/1998/namespace}lang")
            or lang
        )
        resolved = direction(node, flow)
        content = children(node, inherited_lang, resolved)
        if tag not in _BRANCHES:
            return content
        projected = f"h{min(6, int(tag[1]) + 1)}" if tag in {f"h{i}" for i in range(1, 7)} else tag
        value: dict[str, Any] = {
            "kind": projected,
            "lang": inherited_lang,
            "dir": resolved,
            "children": content,
        }
        if tag in ("span", "a", "xref"):
            # These wrappers add no literal formatting. Flow children retain the
            # resolved language/direction, while adjacent inline runs keep theirs.
            output = []
            inline: list[dict[str, Any]] = []
            for child in content:
                if child["kind"] in (
                    "text",
                    "br",
                    "media_gap",
                    "span",
                    "strong",
                    "em",
                    "b",
                    "i",
                    "u",
                    "s",
                    "cite",
                    "sup",
                    "sub",
                    "code",
                    "a",
                    "xref",
                ):
                    inline.append(child)
                else:
                    if inline:
                        output.append({**value, "children": inline})
                        inline = []
                    output.append(child)
            if inline or not output:
                output.append({**value, "children": inline})
            return output
        if tag == "table" and any(
            child["kind"] not in ("thead", "tbody", "tfoot", "tr")
            and not (child["kind"] == "text" and not child["text"].strip("\t\n\f\r "))
            for child in content
        ):
            raise SourceExcerptFormatLimit("unsupported_structure")
        if tag == "table" and node.get("data-nexus-incomplete-table") == "true":
            incomplete.add(id(value))
        if tag == "ol":
            value.update(
                start=_html_integer(
                    node.get("start"),
                    sum(child.tag == "li" for child in node) if "reversed" in node.attrib else 1,
                ),
                reversed="reversed" in node.attrib,
            )
        elif tag == "li":
            value["value"] = (
                _html_integer(node.get("value"), 0) if node.get("value") is not None else None
            )
        elif tag in ("td", "th"):
            span = _html_integer(node.get("rowspan"), 1)
            span = min(65534, span) if span >= 0 else 1
            scope = (node.get("scope") or "").lower()
            value.update(
                col_span=min(1000, max(1, _html_integer(node.get("colspan"), 1))),
                row_span=span,
                scope=scope if scope in ("row", "col", "rowgroup", "colgroup") else None,
            )
        return [value]

    content = children(root, root.get("lang"), direction(root, "ltr"))
    body: dict[str, Any] = {
        "structure": "captured",
        "lang": root.get("lang"),
        "dir": direction(root, "ltr"),
        "content": content,
        "selection": {
            "start": {"path": [], "offset": 0},
            "end": {"path": [], "offset": len(content)},
        },
    }
    unsupported_paths: set[tuple[int, ...]] = set()
    incomplete_paths: set[tuple[int, ...]] = set()

    def inspect(nodes: list[dict[str, Any]], path: tuple[int, ...] = ()) -> None:
        for index, node in enumerate(nodes):
            at = (*path, index)
            if id(node) in unsupported:
                unsupported_paths.add(at)
            if id(node) in incomplete:
                incomplete_paths.add(at)
            if "children" in node:
                inspect(node["children"], at)

    inspect(content)
    return body, unsupported_paths, incomplete_paths


type _SourceWindow = tuple[str, str, int, bool, bool]
type _RenderWindows = Callable[
    [list[helper.SourceWindow]], list[_SourceWindow | SourceExcerptFormatLimit]
]


def _prepare_windows(
    html: str, canonical: str, intervals: list[tuple[int, int]], events: BinaryIO
) -> tuple[list[tuple[int, int]], int, _RenderWindows]:
    """Scan native source, then materialize only the shared owner's literal window."""
    root = fragment_fromstring(html, create_parent=True)
    target = NativeCanonicalTarget()
    slots: dict[tuple[HtmlElement, str], tuple[int, int]] = {}
    codepoint_slots: dict[tuple[HtmlElement, str], tuple[int, int]] = {}
    bounds: dict[HtmlElement, tuple[int, int]] = {}
    cursor = 0
    codepoint_cursor = 0
    unsupported_intervals: list[tuple[int, int]] = []

    def convert_points(points: list[int], to_utf16: bool) -> dict[int, int]:
        pending = sorted(set(points))
        converted: dict[int, int] = {}
        point = 0
        previous_in = previous_out = 0
        for key, utf_bounds in slots.items():
            cp_bounds = codepoint_slots[key]
            before, after = cp_bounds if to_utf16 else utf_bounds
            out_before, out_after = utf_bounds if to_utf16 else cp_bounds
            while point < len(pending) and pending[point] < before:
                converted[pending[point]] = previous_out + pending[point] - previous_in
                point += 1
            requested = []
            while point < len(pending) and pending[point] <= after:
                value = pending[point]
                if value == before:
                    converted[value] = out_before
                elif value == after:
                    converted[value] = out_after
                else:
                    requested.append(value)
                point += 1
            if requested:
                value = getattr(key[0], key[1]) or ""
                if value.isascii():
                    converted.update((item, out_before + item - before) for item in requested)
                else:
                    index = units = selected = 0
                    for char in value:
                        coordinate = index if to_utf16 else units
                        while (
                            selected < len(requested) and requested[selected] - before == coordinate
                        ):
                            converted[requested[selected]] = out_before + (
                                units if to_utf16 else index
                            )
                            selected += 1
                        if selected == len(requested):
                            break
                        units += 2 if ord(char) > 0xFFFF else 1
                        index += 1
                    if any(item not in converted for item in requested):
                        raise ValueError("Source window split a UTF-16 surrogate pair")
            previous_in, previous_out = after, out_after
        while point < len(pending):
            converted[pending[point]] = previous_out + pending[point] - previous_in
            point += 1
        return converted

    def event(value: dict[str, Any]) -> None:
        events.write(json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode() + b"\n")

    def words(node: HtmlElement, attribute: str) -> None:
        nonlocal cursor, codepoint_cursor
        value = getattr(node, attribute) or ""
        if not value:
            return
        units = len(value.encode("utf-16-le")) // 2
        slots[node, attribute] = (cursor, cursor + units)
        codepoint_slots[node, attribute] = (codepoint_cursor, codepoint_cursor + len(value))
        target.data(value, codepoint_cursor)
        frame_start = cursor
        for offset in range(0, len(value), 4096):
            frame = value[offset : offset + 4096]
            event(
                {
                    "kind": "text",
                    "text": frame,
                    "start": frame_start,
                }
            )
            frame_start += len(frame.encode("utf-16-le")) // 2
        cursor += units
        codepoint_cursor += len(value)

    def walk(node: HtmlElement, index: int, *, artificial: bool = False) -> None:
        nonlocal cursor, codepoint_cursor
        tag = node.tag.lower().rsplit("}", 1)[-1]
        target.start(tag, node.attrib)
        before = cursor
        if (
            tag in ("script", "style", "noscript", "template")
            or "hidden" in node.attrib
            or node.get("aria-hidden") == "true"
        ):
            target.end(tag)
            bounds[node] = (before, cursor)
            return
        embedded = bool(node.get("data-nexus-document-embed-kind"))
        media = tag in ("img", "svg", "iframe", "video", "audio", "object", "embed", "math")
        if embedded or media and not (tag in ("svg", "math") and node.text_content().strip()):
            if embedded:
                event({"kind": "enter", "node_kind": "figure", "index": index, "start": cursor})
            event(
                {
                    "kind": "leaf",
                    "node_kind": "media_gap",
                    "flow": "inline" if tag in ("img", "svg", "math") else "block",
                    "start": cursor,
                }
            )
            cursor += 1
            codepoint_cursor += 1
            if embedded:
                event({"kind": "exit", "node_kind": "figure", "end": cursor})
        elif tag in ("br", "hr"):
            event({"kind": "leaf", "node_kind": tag, "flow": "inline", "start": cursor})
            cursor += 1
            codepoint_cursor += 1
        else:
            kind = f"h{min(6, int(tag[1]) + 1)}" if tag in {f"h{i}" for i in range(1, 7)} else tag
            branch = not artificial and tag in _BRANCHES
            if branch:
                event({"kind": "enter", "node_kind": kind, "index": index, "start": cursor})
            unsupported = tag in ("svg", "math")
            if unsupported:
                event(
                    {
                        "kind": "leaf",
                        "node_kind": "media_gap",
                        "flow": "inline",
                        "start": cursor,
                    }
                )
                cursor += 1
                codepoint_cursor += 1
            words(node, "text")
            for child_index, child in enumerate(node):
                if isinstance(child.tag, str):
                    walk(child, child_index)
                words(child, "tail")
            if unsupported:
                event(
                    {
                        "kind": "leaf",
                        "node_kind": "media_gap",
                        "flow": "inline",
                        "start": cursor,
                    }
                )
                cursor += 1
                codepoint_cursor += 1
                unsupported_intervals.append((before, cursor))
            if branch:
                event({"kind": "exit", "node_kind": kind, "end": cursor})
        target.end(tag)
        bounds[node] = (before, cursor)

    walk(root, 0, artificial=True)
    projection = target.projection()
    if projection.text != canonical:
        raise InvalidRequestError(
            ApiErrorCode.E_INVALID_REQUEST,
            "Source structure disagrees with its canonical publication",
        )
    native = projection.bounds(intervals)
    output: dict[int, _SourceWindow | SourceExcerptFormatLimit] = {}
    supported = []
    for index, (first, end) in enumerate(native):
        if first == 0xFFFFFFFF or end <= first:
            output[index] = SourceExcerptFormatLimit("no_native_text")
        else:
            supported.append(index)
    converted = convert_points([point for index in supported for point in native[index]], True)
    selections = []
    selected = []
    for index in supported:
        first, end = native[index]
        native_start, native_end = converted[first], converted[end]
        if any(lo < native_end and hi > native_start for lo, hi in unsupported_intervals):
            output[index] = SourceExcerptFormatLimit("unsupported_structure")
            continue
        selected.append(index)
        selections.append((native_start, native_end))

    def render(
        windows: list[helper.SourceWindow],
    ) -> list[_SourceWindow | SourceExcerptFormatLimit]:
        converted_windows = convert_points(
            [window[side] for window in windows for side in ("start", "end")], False
        )
        bases = projection.prefixes([converted_windows[window["start"]] for window in windows])

        def copy(node: HtmlElement, inherited: str | None, whole_table: bool = False) -> Any:
            if (
                node.tag in ("script", "style", "noscript", "template")
                or "hidden" in node.attrib
                or node.get("aria-hidden") == "true"
            ):
                return None
            before, after = bounds[node]
            if not whole_table and (after <= left or before >= right):
                return None
            clone = Element(node.tag, dict(node.attrib))
            resolved = direction(node, inherited)
            if resolved is not None:
                clone.set("dir", resolved)
            full_table = whole_table or node.tag == "table" and left <= before and after <= right

            def literal(owner: HtmlElement, attribute: str) -> str | None:
                value = getattr(owner, attribute)
                interval = slots.get((owner, attribute))
                if value is None or interval is None:
                    return value if full_table else None
                lo, hi = interval
                cp_start, cp_end = codepoint_slots[owner, attribute]
                first = (
                    cp_start if left <= lo else cp_end if left >= hi else converted_windows[left]
                )
                end = (
                    cp_start if right <= lo else cp_end if right >= hi else converted_windows[right]
                )
                return value[first - cp_start : end - cp_start] or None

            clone.text = literal(node, "text")
            counter = _html_integer(
                node.get("start"),
                sum(child.tag == "li" for child in node) if "reversed" in node.attrib else 1,
            )
            step = -1 if "reversed" in node.attrib else 1
            for child in node:
                retained = copy(child, resolved, full_table) if isinstance(child.tag, str) else None
                if node.tag == "ol" and child.tag == "li":
                    counter = _html_integer(child.get("value"), counter)
                    if retained is not None:
                        retained.set("value", str(counter))
                    counter += step
                tail = literal(child, "tail")
                if retained is None and tail:
                    # A neutral comment preserves this text slot: merging it with
                    # the preceding slot changes canonical whitespace normalization.
                    retained = Comment("")
                if retained is not None:
                    retained.tail = tail
                    clone.append(retained)
            return clone

        for index, window, base in zip(selected, windows, bases, strict=True):
            start, end = intervals[index]
            left, right = window["start"], window["end"]
            bounded = copy(root, "ltr")
            if bounded is None:
                raise ValueError("Source window lost its selection")
            candidate = inner_html(bounded)
            projected = generate_canonical_text(candidate)
            if canonical[
                base : base + len(projected)
            ] != projected or not base <= start < end <= base + len(projected):
                raise InvalidRequestError(
                    ApiErrorCode.E_INVALID_REQUEST,
                    "Source window changed its canonical publication correspondence",
                )
            output[index] = (
                candidate,
                projected,
                base,
                window["truncated_before"],
                window["truncated_after"],
            )
        return [output[index] for index in range(len(intervals))]

    return selections, cursor, render


def source_excerpts(db: Session, requests: list[SourceExcerptRequest]) -> list[FrozenExcerpt]:
    """Prove every requested selection's faithful structure, or refuse the capture."""
    from nexus.services.media_text_scope import read_media_text_scope
    from nexus.services.reader_text_slice import ReaderTextSlice
    from nexus.services.resource_items.locations import source_identities

    if not requests:
        return []
    fragments = {
        row.id: row
        for row in db.execute(
            text(
                "SELECT id,media_id,x_post_capture_id,html_sanitized,canonical_text FROM fragments WHERE id=ANY(:ids)"
            ),
            {"ids": list({request.fragment_id for request in requests})},
        )
    }
    readings = list({request.reading_id for request in requests})
    identities = source_identities(db, readings)
    identities.update(
        {
            row.id: f"capture:{row.x_post_capture_id}"
            for row in fragments.values()
            if row.x_post_capture_id is not None
        }
    )
    piece_ids = set(
        db.scalars(
            text("SELECT media_id FROM media_parts WHERE media_id=ANY(:ids)"), {"ids": readings}
        )
    )
    pieces = {
        reading: {
            interval.fragment_id: interval
            for interval in read_media_text_scope(db, reading).fragment_intervals
        }
        for reading in piece_ids
    }
    run = session_runner(db)
    groups: dict[tuple[UUID, UUID], list[int]] = {}
    for index, request in enumerate(requests):
        row = fragments[request.fragment_id]
        if not 0 <= request.start < request.end <= len(row.canonical_text):
            raise InvalidRequestError(
                ApiErrorCode.E_INVALID_REQUEST, "Selection is outside its source"
            )
        if request.reading_id in pieces:
            interval = pieces[request.reading_id].get(row.id)
            if (
                interval is None
                or not interval.start_offset <= request.start < request.end <= interval.end_offset
            ):
                raise InvalidRequestError(
                    ApiErrorCode.E_INVALID_REQUEST, "Selection is outside its reading"
                )
        elif row.media_id != request.reading_id and not (
            row.x_post_capture_id is not None and row.id == request.reading_id
        ):
            raise InvalidRequestError(
                ApiErrorCode.E_INVALID_REQUEST, "Selection is outside its source"
            )
        groups.setdefault((request.reading_id, row.id), []).append(index)

    windows: dict[int, _SourceWindow] = {}
    # Retain at most two parsed native trees while the helper scans their events.
    for group_pair in batched(groups.items(), 2):
        with tempfile.TemporaryFile() as events:
            batches: list[helper.WindowBatch] = []
            plans = []
            for (reading, fragment), indices in group_pair:
                row = fragments[fragment]
                source = (
                    pieces[reading][fragment].clip(row.html_sanitized, row.canonical_text)
                    if reading in pieces
                    else ReaderTextSlice(row.html_sanitized or "", row.canonical_text, 0)
                )
                base = source.source_start_offset
                offset = events.tell()
                selections, size, render = _prepare_windows(
                    source.html_sanitized,
                    source.canonical_text,
                    [
                        (requests[index].start - base, requests[index].end - base)
                        for index in indices
                    ],
                    events,
                )
                # A whole native selection has no optional context on either side.
                whole = all(start == 0 and end == size for start, end in selections)
                plans.append(
                    (
                        indices,
                        base,
                        render,
                        [
                            helper.SourceWindow(
                                start=0, end=size, truncated_before=False, truncated_after=False
                            )
                            for _ in selections
                        ]
                        if whole
                        else None,
                    )
                )
                if whole:
                    events.seek(offset)
                    events.truncate()
                else:
                    batches.append((events.tell() - offset, selections))
            scanned = iter(helper.source_windows(events, batches, run=run))
            for indices, base, render, whole_windows in plans:
                values = render(next(scanned) if whole_windows is None else whole_windows)
                for index, value in zip(indices, values, strict=True):
                    if isinstance(value, SourceExcerptFormatLimit):
                        raise value
                    candidate, projected, offset, before, after = value
                    windows[index] = (candidate, projected, base + offset, before, after)
    items = []
    incomplete = []
    for index, (html, canonical, base, _, _) in windows.items():
        request = requests[index]
        row = fragments[request.fragment_id]
        body, unsupported_paths, incomplete_paths = _tree(html)
        items.append(
            {
                "body": body,
                "start_offset": request.start - base,
                "end_offset": request.end - base,
                "unsupported_paths": sorted(unsupported_paths),
                "source_extent": {
                    "reading_ref": f"fragment:{row.id}"
                    if row.x_post_capture_id is not None
                    else f"media:{request.reading_id}",
                    "document_identity": identities[request.reading_id],
                    "fragment_id": str(request.fragment_id),
                    "start_offset": base,
                    "end_offset": base + len(canonical),
                },
            }
        )
        incomplete.append(incomplete_paths)
    outcomes: dict[int, FrozenExcerpt] = {}
    for index, mapping, incomplete_paths in zip(
        windows,
        helper.call_items("capture_source_excerpts", items, run=run),
        incomplete,
        strict=True,
    ):
        request = requests[index]
        _, canonical, base, before, after = windows[index]
        if mapping["emitted"] != canonical:
            raise InvalidRequestError(
                ApiErrorCode.E_INVALID_REQUEST,
                "Source structure disagrees with its canonical publication",
            )
        selection = mapping["selection"]
        if selection is None:
            raise SourceExcerptFormatLimit("no_native_text")
        intervals = [
            (interval["start_offset"] + base, interval["end_offset"] + base)
            for interval in mapping["unsupported_intervals"]
        ]
        if any(left < request.end and right > request.start for left, right in intervals):
            raise SourceExcerptFormatLimit("unsupported_structure")
        first_path, last_path = tuple(selection["start"]["path"]), tuple(selection["end"]["path"])
        if any(
            first_path[: len(path)] == path
            or last_path[: len(path)] == path
            or first_path < path < last_path
            for path in incomplete_paths
        ):
            raise SourceExcerptFormatLimit("incomplete_table")
        if mapping["error"] is not None:
            raise RuntimeError(
                f"Authored capture_source_excerpts rejected generated source: {mapping['error']}"
            )
        value = FrozenExcerpt.model_validate(mapping["excerpt"])
        value.truncated_before = value.truncated_before or before
        value.truncated_after = value.truncated_after or after
        extent = value.source_extent
        assert extent is not None, "captured source excerpt lost its extent"
        if any(
            left < extent.end_offset and right > extent.start_offset for left, right in intervals
        ):
            raise SourceExcerptFormatLimit("unsupported_structure")
        outcomes[index] = value
    return [outcomes[index] for index in range(len(requests))]
