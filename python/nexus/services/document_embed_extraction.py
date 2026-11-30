"""Typed inline embed detection for web article source HTML."""

from __future__ import annotations

from copy import deepcopy
from dataclasses import dataclass
from typing import Literal
from urllib.parse import urljoin, urlparse

from lxml.html import Element, HtmlElement

from nexus.errors import InvalidRequestError
from nexus.schemas.document_embeds import (
    DocumentEmbedKind,
    DocumentEmbedProvider,
    DocumentEmbedSourceShape,
)
from nexus.services.html_tree import inner_html, parse_html_document
from nexus.services.url_normalize import validate_requested_url
from nexus.services.x_identity import classify_x_url
from nexus.services.youtube_identity import classify_youtube_url
from nexus.text import normalize_whitespace

_MAX_PLACEHOLDER_TEXT_LENGTH = 512
_MAX_TITLE_LENGTH = 300


@dataclass(frozen=True, slots=True)
class DocumentEmbedTargetAcceptSource:
    provider_id: str
    canonical_url: str


@dataclass(frozen=True, slots=True)
class DocumentEmbedTargetXQuote:
    provider_id: str
    canonical_url: str
    excerpt_html: str | None
    attribution_text: str | None


@dataclass(frozen=True, slots=True)
class DocumentEmbedTargetTerminal:
    status: Literal["unsupported", "failed"]
    error_code: str | None
    error_message: str | None


type DocumentEmbedTargetOutcome = (
    DocumentEmbedTargetAcceptSource | DocumentEmbedTargetTerminal | DocumentEmbedTargetXQuote
)


@dataclass(frozen=True, slots=True)
class DetectedDocumentEmbed:
    ordinal: int
    occurrence_key: str
    provider: DocumentEmbedProvider
    embed_kind: DocumentEmbedKind
    source_shape: DocumentEmbedSourceShape
    target: DocumentEmbedTargetOutcome
    placeholder_text: str
    title: str | None = None

    @property
    def provider_target_ref(self) -> str | None:
        return (
            None
            if isinstance(self.target, DocumentEmbedTargetTerminal)
            else self.target.provider_id
        )


@dataclass(frozen=True, slots=True)
class ExtractedDocumentEmbeds:
    html: str
    embeds: list[DetectedDocumentEmbed]
    diagnostics: dict[str, object]


def occurrence_key(ordinal: int, provider: str, provider_target_ref: str | None) -> str:
    return f"embed:{ordinal:06d}:{provider}:{provider_target_ref or 'none'}"


def extract_document_embeds(html: str, base_url: str) -> ExtractedDocumentEmbeds:
    """Replace every detected embed with a placeholder figure, in document order."""
    if not html.strip():
        return ExtractedDocumentEmbeds(html="", embeds=[], diagnostics={"detected_count": 0})
    doc = parse_html_document(html)
    body = doc.body
    if body is None:
        return ExtractedDocumentEmbeds(html=html, embeds=[], diagnostics={"detected_count": 0})

    embeds: list[DetectedDocumentEmbed] = []
    for element in list(body.iter()):
        if not isinstance(element, HtmlElement):
            continue
        tag = str(element.tag).lower()
        if tag == "iframe":
            detected = _detect_iframe(element, base_url, len(embeds))
        elif tag == "blockquote" and "twitter-tweet" in (element.get("class") or "").split():
            detected = _detect_x_blockquote(element, base_url, len(embeds))
        else:
            continue
        if detected is None:
            continue
        _replace_with_placeholder(element, detected)
        embeds.append(detected)

    return ExtractedDocumentEmbeds(
        html=inner_html(body),
        embeds=embeds,
        diagnostics={"detected_count": len(embeds)},
    )


def _detect_iframe(element: HtmlElement, base_url: str, ordinal: int) -> DetectedDocumentEmbed:
    src = (element.get("src") or "").strip()
    absolute_url = urljoin(base_url, src) if src else ""
    if src:
        try:
            validate_requested_url(absolute_url)
        except InvalidRequestError:
            src = ""
    if not src:
        return DetectedDocumentEmbed(
            ordinal=ordinal,
            occurrence_key=occurrence_key(ordinal, "unknown", None),
            provider="unknown",
            embed_kind="unknown",
            source_shape="iframe",
            placeholder_text="Embedded content unavailable",
            target=DocumentEmbedTargetTerminal(
                "failed",
                "missing_src" if not absolute_url else "unsafe_url",
                "Iframe embed did not include a source URL."
                if not absolute_url
                else "Iframe embed source URL is unsafe.",
            ),
        )

    youtube = classify_youtube_url(absolute_url)
    if youtube is None:
        hostname = urlparse(absolute_url).hostname or "unknown provider"
        return DetectedDocumentEmbed(
            ordinal=ordinal,
            occurrence_key=occurrence_key(ordinal, "generic", None),
            provider="generic",
            embed_kind="unknown",
            source_shape="iframe",
            target=DocumentEmbedTargetTerminal("unsupported", None, None),
            placeholder_text=f"Unsupported embedded content: {hostname}",
        )
    title = _clip(normalize_whitespace(element.get("title") or ""), _MAX_TITLE_LENGTH) or None
    return DetectedDocumentEmbed(
        ordinal=ordinal,
        occurrence_key=occurrence_key(ordinal, "youtube", youtube.provider_video_id),
        provider="youtube",
        embed_kind="video",
        source_shape="iframe",
        target=DocumentEmbedTargetAcceptSource(youtube.provider_video_id, youtube.watch_url),
        placeholder_text=_clip(
            f"Embedded video: {title or 'YouTube video'}", _MAX_PLACEHOLDER_TEXT_LENGTH
        ),
        title=title,
    )


def _detect_x_blockquote(
    element: HtmlElement, base_url: str, ordinal: int
) -> DetectedDocumentEmbed | None:
    # Twitter's attribution permalink follows the quoted prose. Links inside a
    # paragraph are quotations themselves and cannot establish the source identity.
    links = element.xpath("./a[@href] | ./footer//a[@href] | ./cite//a[@href]")
    candidates = []
    for link in links:
        absolute_url = urljoin(base_url, link.get("href") or "")
        try:
            validate_requested_url(absolute_url)
        except InvalidRequestError:
            continue
        identity = classify_x_url(absolute_url)
        if identity is not None:
            candidates.append((identity, link))
    if len({item.provider_id for item, _link in candidates}) != 1:
        return None
    identity, _link = candidates[-1]
    excerpt = deepcopy(element)
    reference_links = {link for _identity, link in candidates}
    attribution = [element.text] if element.text else []
    excerpt.text = None
    for child, captured_child in zip(element, list(excerpt), strict=True):
        if child in reference_links or child.tag in ("footer", "cite"):
            attribution.append(child.text_content())
            excerpt.remove(captured_child)
        if child.tail:
            attribution.append(child.tail)
        captured_child.tail = None
    for image in excerpt.iter("img"):
        if image.get("src"):
            image.set("src", urljoin(base_url, image.get("src")))
    for link in excerpt.iter("a"):
        if link.get("href"):
            link.set("href", urljoin(base_url, link.get("href")))
    return DetectedDocumentEmbed(
        ordinal=ordinal,
        occurrence_key=occurrence_key(ordinal, "x", identity.provider_id),
        provider="x",
        embed_kind="post",
        source_shape="blockquote",
        placeholder_text="",
        target=DocumentEmbedTargetXQuote(
            identity.provider_id,
            identity.canonical_url,
            inner_html(excerpt) or None,
            " ".join(text.strip() for text in attribution if text.strip()) or None,
        ),
    )


def _replace_with_placeholder(element: HtmlElement, embed: DetectedDocumentEmbed) -> None:
    parent = element.getparent()
    if parent is None:
        return
    figure = Element("figure")
    figure.set("data-nexus-document-embed-id", embed.occurrence_key)
    figure.set("data-nexus-document-embed-kind", f"{embed.provider}_{embed.embed_kind}")
    caption = Element("figcaption")
    if isinstance(embed.target, DocumentEmbedTargetXQuote):
        link = Element("a", href=embed.target.canonical_url)
        link.text = "open on x"
        caption.append(link)
    else:
        caption.text = embed.placeholder_text
    figure.append(caption)
    figure.tail = element.tail
    parent.replace(element, figure)


def _clip(value: str, max_length: int) -> str:
    return value[:max_length].rstrip()
