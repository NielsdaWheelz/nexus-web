"""Closed frozen reader excerpts; the semantic kernel owns their tree invariants."""

from typing import Annotated, Literal

from pydantic import Field

from nexus.schemas.closed import Closed


class ExcerptPoint(Closed):
    path: list[int]
    offset: int


class ExcerptRange(Closed):
    start: ExcerptPoint
    end: ExcerptPoint


class ExcerptExtent(Closed):
    reading_ref: str
    document_identity: str
    fragment_id: str
    start_offset: int
    end_offset: int


class ExcerptText(Closed):
    kind: Literal["text"]
    text: str


class ExcerptBreak(Closed):
    kind: Literal["br", "hr"]


class ExcerptMediaGap(Closed):
    kind: Literal["media_gap"]
    media_kind: Literal["image", "svg", "embed"]
    flow: Literal["inline", "block"]


class ExcerptBranch(Closed):
    kind: Literal[
        "p",
        "div",
        "span",
        "section",
        "article",
        "header",
        "footer",
        "nav",
        "aside",
        "main",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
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
        "pre",
        "blockquote",
        "a",
        "xref",
        "ul",
        "dl",
        "dt",
        "dd",
        "figure",
        "figcaption",
        "table",
        "thead",
        "tbody",
        "tfoot",
        "tr",
    ]
    lang: str | None
    dir: Literal["ltr", "rtl", "auto"] | None
    children: list["ExcerptNode"]


class ExcerptOrderedList(Closed):
    kind: Literal["ol"]
    lang: str | None
    dir: Literal["ltr", "rtl", "auto"] | None
    children: list["ExcerptNode"]
    start: int
    reversed: bool


class ExcerptListItem(Closed):
    kind: Literal["li"]
    lang: str | None
    dir: Literal["ltr", "rtl", "auto"] | None
    children: list["ExcerptNode"]
    value: int | None


class ExcerptCell(Closed):
    kind: Literal["td", "th"]
    lang: str | None
    dir: Literal["ltr", "rtl", "auto"] | None
    children: list["ExcerptNode"]
    col_span: int
    row_span: int
    scope: Literal["row", "col", "rowgroup", "colgroup"] | None


ExcerptNode = Annotated[
    ExcerptText
    | ExcerptBreak
    | ExcerptMediaGap
    | ExcerptBranch
    | ExcerptOrderedList
    | ExcerptListItem
    | ExcerptCell,
    Field(discriminator="kind"),
]


class ExcerptBody(Closed):
    structure: Literal["captured", "unknown", "plain"]
    lang: str | None
    dir: Literal["ltr", "rtl"] | None
    content: list[ExcerptNode]
    selection: ExcerptRange


class FrozenExcerpt(ExcerptBody):
    source_extent: ExcerptExtent | None
    truncated_before: bool | None
    truncated_after: bool | None


class ExcerptContentView(Closed):
    kind: Literal["content"]
    body: ExcerptBody
    omitted_before: bool | None
    omitted_after: bool | None
    selected_truncated_before: bool
    selected_truncated_after: bool


class ExcerptTableSummary(Closed):
    kind: Literal["table_summary"]


ExcerptView = Annotated[ExcerptContentView | ExcerptTableSummary, Field(discriminator="kind")]
ExcerptMode = Literal["compact", "full"]


class ExcerptTextParts(Closed):
    prefix: str
    exact: str
    suffix: str


class ExcerptCanonicalSelection(Closed):
    start_offset: int
    end_offset: int


class ExcerptCaptureProof(Closed):
    emitted: str
    length: int
    selection: ExcerptCanonicalSelection | None
    text_parts: ExcerptTextParts


class ExcerptProjection(Closed):
    view: ExcerptView
    text_parts: ExcerptTextParts | None
    capture_revision: str


class ExcerptPreview(Closed):
    excerpt: ExcerptView
    capture_revision: str
