"""Canonical quote normalization and identity for passage lookup."""

import hashlib
import json

from nexus.services import text_quote


def normalize_quote_text(text: str) -> str:
    """Canonical quote normalization: NFC, whitespace runs -> U+0020, trimmed."""
    return text_quote.normalize_for_match(text).text.strip()


def compute_anchor_key(*, exact: str, prefix: str, suffix: str) -> str:
    """sha256 hex over canonical JSON of the already-normalized quote identity."""
    canonical = json.dumps(
        {"exact": exact, "prefix": prefix, "suffix": suffix},
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()
