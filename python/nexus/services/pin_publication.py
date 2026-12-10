"""Materialize exactly the normal authorized reader and the resources it uses."""

from __future__ import annotations

import hashlib
import json
import re
import tempfile
import time
from io import BytesIO
from typing import Any, BinaryIO
from urllib.parse import parse_qs, unquote, urlencode, urlsplit
from uuid import UUID, uuid4

from lxml import html
from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.db.models import PinObject
from nexus.errors import ApiError, InvalidRequestError
from nexus.schemas.media import MediaOut
from nexus.schemas.pins import PinComponent, PinManifest, Role, Selection
from nexus.services import (
    episode_download,
    media,
    reader_apparatus,
    reader_document,
    reader_document_map,
)
from nexus.services.consumption import reader_cursor, state
from nexus.services.epub_assets import resolve_epub_asset
from nexus.services.image_validation import MAX_IMAGE_BYTES, validate_image
from nexus.services.media_text_scope import rendered_asset_urls
from nexus.services.net.safe_fetch import SafeFetchFailed, safe_stream
from nexus.services.pin_scope import include_piece_extents
from nexus.services.resource_graph.refs import ResourceRef, parse_resource_ref
from nexus.services.x_source import require_readable_x_capture
from nexus.storage.client import get_storage_client
from nexus.storage.errors import StorageError


def encode(value: Any) -> bytes:
    return json.dumps(
        value, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    ).encode()


def digest(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def audio_type(prefix: bytes, declared: str) -> str:
    # Container signature admits stored bytes; the device decoder establishes playability.
    if prefix.startswith(b"ID3"):
        return "audio/mpeg"
    if prefix.startswith(b"fLaC"):
        return "audio/flac"
    if prefix.startswith(b"OggS"):
        return "audio/ogg"
    if prefix.startswith(b"RIFF") and prefix[8:12] == b"WAVE":
        return "audio/wav"
    if prefix[4:8] == b"ftyp":
        return "audio/mp4"
    if prefix.startswith(bytes.fromhex("1a45dfa3")) and declared == "audio/webm":
        return declared
    if len(prefix) >= 4 and prefix[0] == 255 and prefix[1] & 224 == 224:
        return "audio/aac" if prefix[1] & 6 == 0 else "audio/mpeg"
    raise ValueError("unrecognized audio container")


class Publication:
    def __init__(self, db: Session, viewer: UUID, ref: str, selection: Selection, deadline: float):
        self.db = db
        self.viewer = viewer
        self.ref = ref
        self.selection: Selection = selection
        self.id = UUID(ref.split(":")[1])
        self.deadline = deadline
        self.edition_members: set[str] = set()
        self.collect_body_assets = True
        self.overlay_reader = hashlib.sha256()
        self.components: dict[str, PinComponent] = {}
        self.scope = {ref}
        self.watch = {ref, f"account:{viewer}"}
        self.external = False
        self.title = ""
        self.identity: str | None = None
        self.reader_edition = hashlib.sha256()
        self.apparatus: set[UUID] = set()

    def check_time(self):
        if time.monotonic() >= self.deadline:
            raise TimeoutError("publication build exceeded its deadline")

    def add(
        self,
        role: Role,
        source: str,
        coverage: str,
        mime: str | None = None,
        size: int | None = None,
        sha: str | None = None,
    ):
        key = digest(f"{role}\n{source}".encode())
        if self.collect_body_assets and role in (
            "image",
            "asset",
            "audio",
            "artwork",
            "pdf",
            "video",
        ):
            self.edition_members.add(key)
        self.components[key] = PinComponent.model_validate(
            dict(
                key=key,
                role=role,
                source=source,
                coverage=coverage,
                mime=mime,
                byte_count=size,
                digest=sha,
            )
        )

    def store(self, file: BinaryIO, mime: str) -> tuple[int, str]:
        self.check_time()
        size = file.seek(0, 2)
        file.seek(0)
        hasher = hashlib.sha256()
        while chunk := file.read(1024 * 1024):
            self.check_time()
            hasher.update(chunk)
        sha = hasher.hexdigest()
        existing = self.db.get(PinObject, (self.viewer, sha))
        if not existing:
            # A swept staging name can never be reused while a prior deletion is in flight.
            path = f"media/{self.viewer}/pins/{uuid4()}"
            file.seek(0)
            get_storage_client().put_object(path, file, content_type=mime)
            self.db.execute(
                text(
                    "INSERT INTO pin_objects(account_id,digest,storage_path) VALUES(:a,:d,:p) ON CONFLICT DO NOTHING"
                ),
                {"a": self.viewer, "d": sha, "p": path},
            )
        return size, sha

    def add_json(self, role: Role, source: str, value: Any):
        size, sha = self.store(BytesIO(encode(value)), "application/json")
        self.add(role, source, "present", "application/json", size, sha)

    def remote(self, role: Role, source: str, url: str):
        self.external = True
        self.check_time()
        args = {"a": self.viewer, "source": url, "role": "audio" if role == "audio" else "image"}
        cached = self.db.execute(
            text("""SELECT mime,byte_count,digest,validator,final_url,
            checked_at>now()-interval '1 day' AS fresh FROM pin_external_objects
            WHERE account_id=:a AND source=:source AND purpose=:role"""),
            args,
        ).one_or_none()
        if cached and cached.fresh:
            self.add(
                role,
                source,
                "present" if cached.digest else "unavailable",
                cached.mime,
                cached.byte_count,
                cached.digest,
            )
            return
        conditional = (
            (cached.final_url, cached.validator)
            if cached and cached.final_url and cached.validator
            else None
        )
        audio = role == "audio"
        try:
            with tempfile.TemporaryFile() as file:

                def receive(chunk: bytes) -> None:
                    self.check_time()
                    file.write(chunk)

                headers = safe_stream(
                    url,
                    max_bytes=1024 * 1024 * 1024 if audio else MAX_IMAGE_BYTES,
                    timeout_s=min(120 if audio else 10, self.deadline - time.monotonic()),
                    sink=receive,
                    allowed_ports=frozenset({80, 443}),
                    max_redirects=3 if audio else 1,
                    headers={"Accept": "audio/*,*/*;q=0.8" if audio else "image/*,*/*;q=0.8"},
                    revalidate=conditional,
                )
                if headers.not_modified and cached:
                    mime, size, sha = cached.mime, cached.byte_count, cached.digest
                else:
                    file.seek(0)
                    if audio:
                        mime = audio_type(file.read(32), headers.content_type)
                    else:
                        image = validate_image(file.read(), headers.content_type)
                        mime = image.content_type
                    size, sha = self.store(file, mime)
            validator, final_url = headers.strong_etag, headers.final_url
        except (ApiError, SafeFetchFailed, ValueError):
            self.add(role, source, "unavailable")
            return
        self.db.execute(
            text("""INSERT INTO pin_external_objects(account_id,source,purpose,checked_at,mime,byte_count,digest,validator,final_url)
          VALUES(:a,:source,:role,now(),:m,:s,:d,:v,:f) ON CONFLICT(account_id,source,purpose) DO UPDATE SET
          checked_at=now(),mime=excluded.mime,byte_count=excluded.byte_count,digest=excluded.digest,
          validator=excluded.validator,final_url=excluded.final_url"""),
            {**args, "m": mime, "s": size, "d": sha, "v": validator, "f": final_url},
        )
        self.add(role, source, "present", mime, size, sha)

    def image(self, src: str):
        if src.startswith("data:"):
            return
        for c in self.components.values():
            if c.source == src and c.role in ("image", "asset", "artwork"):
                if self.collect_body_assets:
                    self.edition_members.add(c.key)
                return
        parsed = urlsplit(src)
        if parsed.scheme in ("http", "https"):
            self.remote("image", src, src)
            return
        if parsed.path == "/api/media/image" and not parsed.netloc:
            urls = parse_qs(parsed.query).get("url", [])
            if len(urls) == 1:
                self.remote("image", src, urls[0])
                return
        match = re.fullmatch(r"/api/(media|x/captures)/([0-9a-f-]{36})/assets/(.+)", parsed.path)
        if match and not parsed.netloc:
            kind, id_text, key = match.groups()
            expected_sha = None
            owner = UUID(id_text)
            try:
                with tempfile.TemporaryFile() as file:
                    if kind == "media":
                        if owner != self.id or not self.ref.startswith("media:"):
                            raise ValueError(
                                "a publication cannot borrow another publication's assets"
                            )
                        path, mime, length = resolve_epub_asset(
                            self.db, self.viewer, owner, unquote(key)
                        )
                        for chunk in get_storage_client().stream_object(path, expected_size=length):
                            self.check_time()
                            file.write(chunk)
                    else:
                        require_readable_x_capture(self.db, viewer_id=self.viewer, capture_id=owner)
                        self.scope.add(f"x_capture:{owner}")
                        row = self.db.execute(
                            text(
                                "SELECT storage_path,size_bytes,mime,sha256 FROM x_post_capture_assets WHERE capture_id=:id AND asset_key=:key"
                            ),
                            {"id": owner, "key": unquote(key)},
                        ).one_or_none()
                        if row is None:
                            raise ValueError("capture image missing")
                        if self.db.get(PinObject, (self.viewer, row.sha256)):
                            self.add("asset", src, "present", row.mime, row.size_bytes, row.sha256)
                            return
                        for chunk in get_storage_client().stream_object(
                            row.storage_path, expected_size=row.size_bytes
                        ):
                            file.write(chunk)
                        mime = row.mime
                        expected_sha = row.sha256
                    size, sha = self.store(file, mime)
                    if expected_sha is not None and expected_sha != sha:
                        raise ValueError("stored capture image failed its publication digest")
                self.add("asset", src, "present", mime, size, sha)
                return
            except (ValueError, ApiError, StorageError):
                pass
        self.add("asset", src, "unavailable")

    def markup(self, markup: str):
        if "<" not in markup:
            return
        tree = html.fragment_fromstring(markup, create_parent=True)
        for placeholder in tree.xpath(".//*[@data-nexus-x-asset and @data-nexus-x-capture]"):
            self.image(
                f"/api/x/captures/{placeholder.get('data-nexus-x-capture')}/assets/{placeholder.get('data-nexus-x-asset')}"
            )
        for src in sorted(rendered_asset_urls(tree)):
            self.image(src)

    def dependencies(self, value: Any):
        if isinstance(value, list):
            for child in value:
                self.dependencies(child)
        elif isinstance(value, dict):
            if value.get("missing") is True:
                if isinstance(value.get("ref"), str):
                    self.watch.add(value["ref"])
                return
            content = value.get("content")
            if (
                isinstance(content, dict)
                and isinstance(content.get("item"), dict)
                and content["item"].get("missing") is True
            ):
                self.dependencies(value.get("direct_facts", []))
                self.watch.update(
                    r for r in (value.get("ref"), content["item"].get("ref")) if isinstance(r, str)
                )
                return
            for key, child in value.items():
                if (
                    key
                    in (
                        "resource_ref",
                        "action_ref",
                        "ref",
                        "source_ref",
                        "reference_ref",
                        "reading_ref",
                    )
                    and isinstance(child, str)
                    and isinstance(parse_resource_ref(child), ResourceRef)
                ):
                    # Unavailable targets may name an identity without disclosing its content.
                    self.watch.add(child)
                    if value.get("status") not in ("missing", "forbidden", "unanchorable"):
                        self.scope.add(child)
                elif key in ("html_sanitized", "body_html_sanitized") and isinstance(child, str):
                    self.markup(child)
                elif key in ("thumbnail_url", "image_url"):
                    url = (
                        child.get("value")
                        if isinstance(child, dict) and child.get("status") == "present"
                        else child
                    )
                    if isinstance(url, str) and url:
                        self.image(url)
                elif key == "edge_id" and isinstance(child, str):
                    self.scope.add(f"edge:{child}")
                elif key == "capture_id" and child and isinstance(child, str):
                    self.scope.add(f"x_capture:{child}")
                else:
                    self.dependencies(child)

    def observe_reader(self, raw: bytes, header: bool) -> None:
        self.check_time()
        value = json.loads(raw)
        if header:
            self.identity = value["identity"]
            # These are viewer projections carried in the ordinary reader envelope.
            overlay = {
                k: value.pop(k) for k in ("title", "embeds", "citation_occurrences") if k in value
            }
            self.collect_body_assets = False
            self.dependencies(overlay)
            self.collect_body_assets = True
            self.overlay_reader.update(encode(overlay))
        self.dependencies(value)
        self.reader_edition.update(hashlib.sha256(encode(value) if header else raw).digest())

    def observe_map(self, value: dict):
        self.check_time()
        self.dependencies(value)
        if value.get("content", {}).get("kind") == "SourceReference":
            self.apparatus.add(UUID(value["ref"].split(":")[1]))

    def add_episode(self, detail: MediaOut, base: str):
        reader = self.components[digest(f"reader\n{base}/reader".encode())]
        ep = episode_download.capture(self.db, self.viewer, detail, reader)
        self.remote("audio", ep.rendition.stream_url, ep.rendition.stream_url)
        if ep.rendition.podcast_id:
            self.watch.add(f"feed:{ep.rendition.podcast_id}")
        self.reader_edition.update(
            encode(
                [
                    ep.show_notes.model_dump(mode="json"),
                    [chapter.model_dump(mode="json") for chapter in ep.rendition.chapters],
                ]
            )
        )
        self.overlay_reader.update(ep.source_key.encode())
        if ep.show_notes.kind == "Available":
            self.markup(ep.show_notes.html)
        if ep.rendition.artwork_url:
            self.remote("artwork", ep.rendition.artwork_url, ep.rendition.artwork_url)
        else:
            self.add("artwork", base + "/artwork", "absent")
        self.add_json("episode", base + "/episode-download", {"data": ep.model_dump(mode="json")})

    def build(self) -> PinManifest:
        viewer, id, db = self.viewer, self.id, self.db
        is_capture = self.ref.startswith("x_capture:")
        base = f"/api/x/captures/{id}" if is_capture else f"/api/media/{id}"
        if is_capture:
            if self.selection != "publication":
                raise InvalidRequestError(message="capture requires publication selection")
            require_readable_x_capture(db, viewer_id=viewer, capture_id=id)
            doc = reader_document.read_capture_document(db, viewer, id, materialize_x_assets=True)
            with tempfile.TemporaryFile() as out:
                out.write(b'{"data":')
                reader_document.write_reader_document(doc, out.write, self.observe_reader)
                out.write(b"}")
                self.add(
                    "reader",
                    base + "/reader",
                    "present",
                    "application/json",
                    *self.store(out, "application/json"),
                )
            self.collect_body_assets = False
            mapped = {
                "data": reader_document_map.get_capture_document_map(
                    db, viewer_id=viewer, capture_id=id
                ).model_dump(mode="json")
            }
            self.dependencies(mapped)
            self.add_json("document_map", base + "/document-map", mapped)
            self.title = doc.title
            cursor = reader_cursor.load_capture(db, viewer_id=viewer, capture_id=id)
            self.add_json(
                "cursor", base + "/reader-state", {"data": cursor.model_dump(mode="json")}
            )
        else:
            detail = media.get_media_for_viewer(db, viewer, id)
            kind = str(detail.kind.value if hasattr(detail.kind, "value") else detail.kind)
            if self.selection != (
                {"podcast_episode": "episode", "video": "transcript"}.get(kind, "publication")
            ):
                raise InvalidRequestError(message="selection does not describe this media")
            self.title = detail.title
            cursor = state.get_reader_cursor(db, viewer, id)
            self.add_json(
                "cursor", base + "/reader-state", {"data": cursor.model_dump(mode="json")}
            )
            info = detail.model_dump(mode="json")
            self.collect_body_assets = False
            self.dependencies(info)
            # The ordinary envelope also seeds local playback and reading state. Those
            # baselines have their own writers and never identify an evidence overlay.
            metadata = {
                k: v
                for k, v in info.items()
                if k
                not in ("consumption", "listening_state", "last_engaged_at", "player_descriptor")
            }
            self.overlay_reader.update(encode(metadata))
            self.add_json("detail", base, {"data": info})
            self.collect_body_assets = True
            for row in db.execute(
                text(
                    "SELECT contributor_id FROM contributor_credits WHERE media_id=:id AND contributor_id IS NOT NULL"
                ),
                {"id": id},
            ):
                self.watch.add(f"contributor:{row.contributor_id}")
            for row in db.execute(
                text("SELECT feed_id FROM feed_entries WHERE media_id=:id"), {"id": id}
            ):
                self.watch.add(f"feed:{row.feed_id}")
            if detail.part_source:
                parent = db.scalar(
                    text("SELECT source_media_id FROM media_parts WHERE media_id=:id"), {"id": id}
                )
                self.watch.add(f"media:{parent}")
            if kind == "video":
                self.add("video", base + "/playback", "external")
            if kind in ("video", "podcast_episode") and str(info["transcript_state"]) not in (
                "ready",
                "partial",
            ):
                self.add(
                    "reader",
                    base + "/reader",
                    "absent"
                    if info["transcript_state"] in (None, "not_requested", "unavailable")
                    else "unavailable",
                )
                if kind == "podcast_episode":
                    self.add_episode(detail, base)
                return self.manifest()
            if kind == "pdf":
                row = db.execute(
                    text(
                        "SELECT storage_path,size_bytes,content_type,source_sha256 FROM media_file WHERE media_id=:id"
                    ),
                    {"id": id},
                ).one()
                if self.db.get(PinObject, (self.viewer, row.source_sha256)):
                    size, sha = row.size_bytes, row.source_sha256
                else:
                    with tempfile.TemporaryFile() as file:
                        for chunk in get_storage_client().stream_object(
                            row.storage_path, expected_size=row.size_bytes
                        ):
                            self.check_time()
                            file.write(chunk)
                        size, sha = self.store(file, "application/pdf")
                    if sha != row.source_sha256:
                        raise ValueError("stored PDF failed its publication digest")
                self.add("pdf", base + "/file", "present", "application/pdf", size, sha)
            with tempfile.TemporaryFile() as out:
                reader_document.write_hosted_reader(
                    db, viewer, id, out.write, pin_assets=True, observe=self.observe_reader
                )
                self.add(
                    "reader",
                    base + "/reader",
                    "present",
                    "application/json",
                    *self.store(out, "application/json"),
                )
            if kind == "podcast_episode":
                self.add_episode(detail, base)
            self.collect_body_assets = False
            with tempfile.TemporaryFile() as out:
                reader_document_map.write_reader_document_map(
                    db, viewer_id=viewer, media_id=id, output=out, observe=self.observe_map
                )
                self.add(
                    "document_map",
                    base + "/document-map",
                    "present",
                    "application/json",
                    *self.store(out, "application/json"),
                )
        visited = {id} if is_capture else set()
        while True:
            remaining = {
                UUID(c.split(":")[1]) for c in self.scope if c.startswith("x_capture:")
            } - visited
            if not remaining:
                break
            for child in sorted(remaining):
                visited.add(child)
                nested = {
                    "data": reader_document_map.get_capture_document_map(
                        db, viewer_id=viewer, capture_id=child
                    ).model_dump(mode="json")
                }
                self.dependencies(nested)
                self.add_json("document_map", f"/api/x/captures/{child}/document-map", nested)
        if self.apparatus:
            if self.identity is None:
                raise ValueError("a source note requires a mounted publication")
            owners = sorted(self.apparatus)
            for start in range(0, len(owners), reader_apparatus.NOTE_BATCH_LIMIT):
                self.check_time()
                for detail in reader_apparatus.get_reader_notes(
                    db,
                    viewer_id=viewer,
                    media_id=id,
                    ids=owners[start : start + reader_apparatus.NOTE_BATCH_LIMIT],
                    expected_identity=self.identity,
                ):
                    body = detail.model_dump(mode="json")
                    self.dependencies(body)
                    item = detail.reference_ref.split(":", 1)[1]
                    path = f"{base}/reader-apparatus/{item}?" + urlencode(
                        {"expected_identity": self.identity}
                    )
                    self.add_json("apparatus", path, {"data": body})
        return self.manifest()

    def manifest(self) -> PinManifest:
        include_piece_extents(self.db, self.scope)
        entries = sorted(self.components.values(), key=lambda c: c.key)
        scope = digest(encode(sorted(self.scope)))
        edition = digest(
            encode(
                [
                    self.reader_edition.hexdigest(),
                    [
                        (c.key, c.coverage, c.digest)
                        for c in entries
                        if c.key in self.edition_members
                    ],
                ]
            )
        )
        overlay = digest(
            encode(
                [
                    self.overlay_reader.hexdigest(),
                    [
                        (c.key, c.digest, c.coverage)
                        for c in entries
                        if c.role not in ("reader", "cursor", "detail", "episode")
                        and c.key not in self.edition_members
                    ],
                ]
            )
        )
        head = digest(
            encode(
                [
                    str(self.viewer),
                    self.ref,
                    self.selection,
                    scope,
                    edition,
                    overlay,
                    [(c.key, c.digest, c.coverage) for c in entries],
                ]
            )
        )
        return PinManifest(
            format=1,
            account_id=self.viewer,
            ref=self.ref,
            selection=self.selection,
            edition=edition,
            overlay=overlay,
            scope=scope,
            manifest_id=head,
            title=self.title,
            publication_identity=self.identity,
            components=entries,
        )
