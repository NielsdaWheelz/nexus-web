"""Web article structure: embeds, sanitized HTML, canonical text, index blocks."""

from __future__ import annotations

import re
import unicodedata
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from dataclasses import replace as dataclass_replace
from typing import assert_never, cast
from urllib.parse import unquote, urldefrag
from uuid import UUID

from lxml.html import HtmlElement, fragment_fromstring

from nexus.errors import ResourceLimitError
from nexus.logging import get_logger
from nexus.schemas.capture_limits import WEB_ARTICLE_HTML_MAX_BYTES
from nexus.schemas.reader_apparatus import NoteRegion
from nexus.schemas.source_issues import SourceIssue, TooManyNotes
from nexus.services.canonicalize import (
    HEADING_TAGS,
    CanonicalStructure,
    canonicalize_structure,
    generate_canonical_text,
)
from nexus.services.document_embed_extraction import (
    DetectedDocumentEmbed,
    extract_document_embeds,
    occurrence_key,
)
from nexus.services.document_embeds import (
    DocumentEmbedArtifactOccurrence,
    DocumentEmbedTargetAcceptSource,
    DocumentEmbedTargetOutcome,
    DocumentEmbedTargetTerminal,
    DocumentEmbedTargetXQuote,
)
from nexus.services.html_apparatus import (
    collect_html_apparatus_targets,
    extract_html_apparatus,
    prepare_apparatus_bodies,
)
from nexus.services.html_tree import inner_html, parse_html_document, serialize_html
from nexus.services.reader_structure import DocumentPoint, DomCut, NavigationNoteIndex
from nexus.services.sanitize_html import sanitize_html
from nexus.text import normalize_whitespace

logger = get_logger(__name__)


@dataclass(frozen=True)
class WebArticleDocumentEmbed:
    detected: DetectedDocumentEmbed
    canonical_start_offset: int | None
    canonical_end_offset: int | None


@dataclass(frozen=True)
class WebArticlePreparedFragment:
    html_sanitized: str
    structure: CanonicalStructure
    apparatus_items: list[dict[str, object]]
    apparatus_edges: list[dict[str, object]]
    document_embeds: list[WebArticleDocumentEmbed]
    source_issues: tuple[SourceIssue, ...]

    @property
    def canonical_text(self) -> str:
        return self.structure.text


@dataclass(frozen=True)
class WebHeading:
    id: str
    label: str
    level: int
    anchor_id: str | None
    parent_id: str | None
    container_end_offset: int | None
    owns_container: bool
    start_cut: DomCut | None
    container_end_cut: DomCut | None
    routine: bool
    section_parent_id: str | None = None


def prepare_web_article_fragment(
    *,
    html: str,
    base_url: str,
    document_url: str,
    fragment_idx: int,
    extract_embeds: bool = False,
    embed_source_html: str | None = None,
    capture_assets: Mapping[str, str] | None = None,
) -> WebArticlePreparedFragment:
    """Embeds, then apparatus, then sanitize, anchor, canonicalize and index."""
    document_url = urldefrag(document_url).url
    if urldefrag(base_url).url != document_url:
        source = parse_html_document(embed_source_html or html)
        documents = [parse_html_document(html)]
        if embed_source_html is not None:
            documents.append(source)
        source_ids = {
            element.get("id")
            for document in documents
            for element in document.iter()
            if element.get("id")
        }
        for document in documents:
            for anchor in document.xpath('.//a[starts-with(@href, "#")]'):
                href = anchor.get("href")
                if unquote(href[1:]) in source_ids:
                    anchor.set("href", document_url + href)
        html = serialize_html(documents[0])
        if embed_source_html is not None:
            embed_source_html = serialize_html(source)
    detected_embeds: list[DetectedDocumentEmbed] = []
    if extract_embeds:
        try:
            extracted = extract_document_embeds(html, base_url)
            detected_embeds = extracted.embeds
            if embed_source_html is not None and embed_source_html != html:
                detected_embeds = _merge_source_only_embeds(
                    detected_embeds, extract_document_embeds(embed_source_html, base_url).embeds
                )
            html = extracted.html
        except Exception:
            logger.warning("document_embed_extraction_failed", exc_info=True)
    try:
        targets, _, _, _ = collect_html_apparatus_targets(
            embed_source_html or html,
            document_href=document_url,
            source_kind=f"web:{fragment_idx}",
            source_ref={
                "format": "html",
                "fragment_idx": fragment_idx,
                "document_href": document_url,
            },
            max_targets=10000,
            max_backlinks=100000,
            max_retained_utf8_bytes=WEB_ARTICLE_HTML_MAX_BYTES,
            entry_openers={},
        )
        html, apparatus_items, apparatus_edges = extract_html_apparatus(
            html,
            source_kind=f"web:{fragment_idx}",
            source_ref={
                "format": "html",
                "fragment_idx": fragment_idx,
                "document_href": document_url,
            },
            document_href=document_url,
            find_target=targets.get,
        )
        source_issues: tuple[SourceIssue, ...] = ()
    except ResourceLimitError:
        # over its budget the apparatus is not extracted: the notes stay inline body text, no
        # stamp survives sanitizing, and the publication says why
        targets, apparatus_items, apparatus_edges = {}, [], []
        source_issues = (TooManyNotes(),)
    existing_keys = {str(item["stable_key"]) for item in apparatus_items}
    referenced_keys = {str(edge["to_stable_key"]) for edge in apparatus_edges}
    for target in targets.values():
        if str(target["stable_key"]) in referenced_keys - existing_keys:
            apparatus_items.append(
                {
                    key: value
                    for key, value in target.items()
                    if key
                    in {
                        "stable_key",
                        "kind",
                        "label",
                        "body_text",
                        "_body_html",
                        "confidence",
                        "extraction_method",
                        "source_ref",
                        "sort_key",
                    }
                }
            )
    prepare_apparatus_bodies(
        apparatus_items,
        sanitize=lambda body: sanitize_html(body, base_url, document_url=document_url),
        media_kind="web_article",
    )
    html_sanitized = add_heading_anchors(
        sanitize_html(
            html,
            base_url,
            document_url=document_url,
            allow_reader_apparatus_attrs=not source_issues,
            allow_document_embed_attrs=extract_embeds,
            capture_assets=capture_assets,
        ),
        fragment_idx=fragment_idx,
    )
    structure = canonicalize_structure(html_sanitized)
    if not structure.text.strip():
        apparatus_items = []
        apparatus_edges = []
    return WebArticlePreparedFragment(
        html_sanitized=html_sanitized,
        structure=structure,
        apparatus_items=apparatus_items,
        apparatus_edges=apparatus_edges,
        document_embeds=_bind_document_embeds(structure, detected_embeds),
        source_issues=source_issues,
    )


def document_embed_artifact_occurrences(
    *,
    fragment_id: UUID,
    document_embeds: list[WebArticleDocumentEmbed],
) -> list[DocumentEmbedArtifactOccurrence]:
    return [
        DocumentEmbedArtifactOccurrence(
            fragment_id=fragment_id,
            ordinal=item.detected.ordinal,
            occurrence_key=item.detected.occurrence_key,
            provider=item.detected.provider,
            embed_kind=item.detected.embed_kind,
            source_shape=item.detected.source_shape,
            source_url=item.detected.source_url,
            canonical_source_url=item.detected.canonical_source_url,
            provider_target_ref=item.detected.provider_target_ref,
            title=item.detected.title,
            authored_text=item.detected.authored_text,
            placeholder_text=item.detected.placeholder_text,
            canonical_start_offset=item.canonical_start_offset,
            canonical_end_offset=item.canonical_end_offset,
            target=_document_embed_target(item.detected),
        )
        for item in document_embeds
    ]


def _document_embed_target(detected: DetectedDocumentEmbed) -> DocumentEmbedTargetOutcome:
    match detected.resolution_status:
        case "pending":
            if detected.provider == "x" and detected.embed_kind == "post":
                assert detected.provider_target_ref is not None
                return DocumentEmbedTargetXQuote(
                    detected.provider_target_ref, detected.excerpt_html, detected.attribution_text
                )
            # Pending extraction is the accepted-source branch; the extraction
            # boundary always supplies its canonical URL.
            return DocumentEmbedTargetAcceptSource(detected.canonical_source_url or "")
        case "unsupported" | "failed" as status:
            return DocumentEmbedTargetTerminal(
                status=status,
                error_code=detected.error_code,
                error_message=detected.error_message,
            )
        case unreachable:
            assert_never(unreachable)


def _bind_document_embeds(
    structure: CanonicalStructure, detected_embeds: list[DetectedDocumentEmbed]
) -> list[WebArticleDocumentEmbed]:
    """Bind X metadata to its exact DOM slot; other providers retain text placeholders."""
    bound: list[WebArticleDocumentEmbed] = []
    cursor = 0
    for detected in detected_embeds:
        if detected.provider == "x":
            slot = structure.x_embed_slots.get(detected.occurrence_key)
            bound.append(WebArticleDocumentEmbed(detected, slot, slot))
            if slot is not None:
                cursor = slot
            continue
        start = structure.text.find(detected.placeholder_text, cursor)
        if start < 0:
            bound.append(WebArticleDocumentEmbed(detected, None, None))
            continue
        cursor = start + len(detected.placeholder_text)
        bound.append(WebArticleDocumentEmbed(detected, start, cursor))
    return bound


def _merge_source_only_embeds(
    detected: list[DetectedDocumentEmbed],
    source_detected: list[DetectedDocumentEmbed],
) -> list[DetectedDocumentEmbed]:
    """Keep embeds the readable HTML dropped, renumbered after the kept ones."""
    seen = {_embed_identity(embed) for embed in detected}
    missing: list[DetectedDocumentEmbed] = []
    for embed in source_detected:
        identity = _embed_identity(embed)
        if identity in seen:
            continue
        seen.add(identity)
        ordinal = len(detected) + len(missing)
        missing.append(
            dataclass_replace(
                embed,
                ordinal=ordinal,
                occurrence_key=occurrence_key(ordinal, embed.provider, embed.provider_target_ref),
            )
        )
    return [*detected, *missing] if missing else detected


def _embed_identity(embed: DetectedDocumentEmbed) -> tuple[str, str, str]:
    target = embed.provider_target_ref or embed.canonical_source_url or embed.source_url
    return (embed.provider, embed.embed_kind, target or embed.occurrence_key)


def add_heading_anchors(html_sanitized: str, *, fragment_idx: int) -> str:
    """Keep authored heading ids; mint stable ids only for unanchored headings."""
    if not html_sanitized.strip():
        return ""
    root = cast(HtmlElement, fragment_fromstring(html_sanitized, create_parent=True))
    used = {
        value.strip()
        for value in root.xpath(".//*[@id or @name]/@id | .//*[@name]/@name")
        if isinstance(value, str) and value.strip()
    }
    ordinal = 0
    for element in root.iter():
        if not isinstance(element, HtmlElement) or str(element.tag).lower() not in HEADING_TAGS:
            continue
        label = normalize_whitespace(generate_canonical_text(serialize_html(element)))
        if not label:
            continue
        prefix = f"nexus-web-heading-{fragment_idx}-{ordinal}-"
        existing_id = element.get("id")
        # Even a duplicate authored id remains source evidence. The canonical
        # structure excludes ambiguous tokens from its navigation index.
        if existing_id:
            ordinal += 1
            continue
        slug = _slug(label)
        anchor_id = f"{prefix}{slug}"
        suffix = 2
        while anchor_id in used:
            anchor_id = f"{prefix}{slug}-{suffix}"
            suffix += 1
        used.add(anchor_id)
        element.set("id", anchor_id)
        ordinal += 1
    return inner_html(root)


def web_article_outline(
    *,
    html_sanitized: str,
    canonical_text: str,
    fragment_idx: int,
    fragment_id: UUID,
    note_regions: Sequence[NoteRegion],
) -> dict[int, WebHeading]:
    """Source headings admitted at nonblank canonical line starts, in document order."""
    source = canonicalize_structure(html_sanitized)
    if source.text != canonical_text:
        raise ValueError("Web heading extraction disagrees with persisted canonical text")
    anchors = {index: anchor for anchor, index in source.anchors.items()}
    headings: dict[int, tuple[str, str]] = {}
    labelled: dict[int, set[int]] = {}
    owners: dict[int, str | None] = {}
    for index, element in enumerate(source.elements):
        if element.tag in {"section", "article"} and element.labelled_by:
            labelled[index] = {
                source.anchors[token] for token in element.labelled_by if token in source.anchors
            }
        if element.tag not in HEADING_TAGS:
            continue
        label = normalize_whitespace(canonical_text[element.start_offset : element.end_offset])
        if not label:
            continue
        heading_id = f"web-heading:{fragment_idx}:{len(headings)}:{_slug(label)}"
        headings[index] = (heading_id, label)
        container = element.parent_container
        if container is not None:
            targets = labelled.get(container)
            matches = (
                index in targets
                if targets
                else element.start_offset == source.elements[container].start_offset
            )
            if matches:
                owners[container] = None if container in owners else heading_id

    notes = NavigationNoteIndex(
        [region for region in note_regions if region.range.start.fragment_id == fragment_id],
        {fragment_id: fragment_idx},
    )
    stack: list[WebHeading] = []
    by_id: dict[str, WebHeading] = {}
    by_start: dict[int, WebHeading] = {}
    for index, (heading_id, label) in headings.items():
        element = source.elements[index]
        level, start = int(element.tag[1]), element.start_offset
        while stack and (
            stack[-1].level >= level
            or (
                stack[-1].container_end_offset is not None
                and stack[-1].container_end_offset <= start
            )
        ):
            stack.pop()
        container = element.parent_container
        nearest = source.elements[container] if container is not None else None
        parent = None
        owns_container = False
        start_cut = DomCut(element.dom_path, "before") if element.dom_path is not None else None
        while container is not None:
            owner = owners.get(container)
            ancestor = source.elements[container]
            if owner == heading_id:
                owns_container = True
                if ancestor.start_offset == start and ancestor.dom_path is not None:
                    start_cut = DomCut(ancestor.dom_path, "before")
            elif owner is not None:
                parent = stack[-1].id if any(h.id == owner for h in stack) else owner
                break
            container = ancestor.parent_container
        if parent is None and stack:
            parent = stack[-1].id
        heading = WebHeading(
            id=heading_id,
            label=label,
            level=level,
            anchor_id=anchors.get(index),
            parent_id=parent,
            owns_container=owns_container,
            container_end_offset=nearest.end_offset if nearest is not None else None,
            start_cut=start_cut,
            container_end_cut=DomCut(nearest.dom_path, "after")
            if nearest is not None and nearest.dom_path is not None
            else None,
            routine=notes.is_routine(DocumentPoint(fragment_idx, start)),
        )
        by_start[start] = by_id[heading_id] = heading
        chain = [heading]
        while parent is not None:
            ancestor_heading = by_id[parent]
            chain.append(ancestor_heading)
            parent = ancestor_heading.parent_id
        stack = list(reversed(chain))

    # A shared offset belongs to its last heading. Only a nonblank line's first
    # codepoint can carry a heading; all authored line separators canonicalize to LF.
    selected = {heading.id: heading for heading in by_start.values()}
    outline = {}
    for start, heading in by_start.items():
        if (start and canonical_text[start - 1] != "\n") or canonical_text[start] == "\n":
            continue
        parent = heading.parent_id
        while parent is not None and not selected[parent].routine:
            parent = selected[parent].parent_id
        outline[start] = dataclass_replace(heading, section_parent_id=parent) if parent else heading
    return outline


def _slug(value: str) -> str:
    ascii_value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_value.lower()).strip("-") or "section"
