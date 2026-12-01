"""Verbatim codepoint wire view of the authored single-block inline grammar."""

import hashlib
import json
from typing import Any

from fastapi import HTTPException


def canonical(value: object) -> str:
    return json.dumps(
        value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False
    )


def digest(value: object) -> str:
    return hashlib.sha256(canonical(value).encode()).hexdigest()


def lines(value: str, marks: list | None = None) -> list[dict]:
    if "\x00" in value:
        raise HTTPException(422, "writing cannot contain a null character")
    nodes = []
    for index, line in enumerate(value.split("\n")):
        if index:
            nodes.append({"type": "hard_break"})
        if line:
            nodes.append({"type": "text", "text": line})
    if marks:
        for node in nodes:
            node["marks"] = marks
    return nodes


def piece(node: dict) -> str:
    match node["type"]:
        case "text":
            return node["text"]
        case "hard_break":
            return "\n"
        case "resource_embed" | "image":
            return "\ufffc"
        case _:
            raise ValueError("unknown stored inline node")


def project(body: dict) -> tuple[str, list[dict]]:
    parts = []
    atoms = []
    offset = 0
    for node in body.get("content", []):
        value = piece(node)
        if node["type"] in ("resource_embed", "image"):
            attrs = node["attrs"]
            label = attrs.get("label", attrs.get("alt")) or attrs.get("resource_ref")
            atoms.append({"offset": offset, "type": node["type"], "label": label})
        parts.append(value)
        offset += len(value)
    return "".join(parts), atoms


def chunk(value: str, start: int) -> dict:
    if start > len(value):
        raise HTTPException(400, "invalid text position")
    # A UTF-8 sequence clipped at its trailing boundary is the only partial scalar.
    part = value[start : start + 8192].encode()[:8192].decode(errors="ignore")
    return {"start": start, "end": start + len(part), "text": part}


def replacement(body: dict, start: int, end: int, value: str) -> dict[str, Any]:
    if start < 0 or start > end:
        raise HTTPException(422, "invalid edit range")
    text, atoms = project(body)
    if end > len(text) or any(start <= atom["offset"] < end for atom in atoms):
        raise HTTPException(422, "edit crosses an atom or the end of the note")
    left, right, covered = [], [], []
    pos = 0
    for node in body.get("content", []):
        stop = pos + len(piece(node))
        marks = node.get("marks", [])
        if pos < start <= stop:
            left = marks
        if pos <= end < stop:
            right = marks
        if start < stop and pos < end:
            covered.append(marks)
        pos = stop
    uniform = covered and all(other == covered[0] for other in covered)
    marks = covered[0] if uniform else [mark for mark in left if mark in right]
    return {
        "from": len(text[:start].encode("utf-16-le")) // 2,
        "to": len(text[:end].encode("utf-16-le")) // 2,
        "content": lines(value, marks),
    }
