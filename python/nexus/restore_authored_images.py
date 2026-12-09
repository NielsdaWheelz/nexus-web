"""Reconcile frozen device exports into an isolated restored database.

Use --verify-archives --account UUID --archive SHA256 PATH (repeat for every surviving
device) before restoring the backup. With DATABASE_URL for the isolated restore, the
default compares its inventory; --repair inserts missing originals and verifies readback.
"""

import argparse
import hashlib
import json
import os
import tarfile
from dataclasses import dataclass, replace
from pathlib import Path
from uuid import UUID

from pydantic import UUID4, Field, StrictBool
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from nexus.errors import NotFoundError
from nexus.schemas.closed import Closed
from nexus.services.authored import images
from nexus.services.image_validation import MAX_AUTHORED_IMAGE_BYTES, validate_authored_image


class ImageRecord(Closed):
    id: UUID4
    length: int = Field(strict=True, gt=0, le=MAX_AUTHORED_IMAGE_BYTES)
    sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    conflict: StrictBool


class Manifest(Closed):
    account_id: UUID
    row_count: int = Field(strict=True, ge=0)
    images: list[ImageRecord]


@dataclass(frozen=True)
class Original:
    path: Path
    offset: int
    length: int
    sha256: str
    conflict: bool = False

    def read(self) -> bytes:
        with self.path.open("rb") as source:
            source.seek(self.offset)
            data = source.read(self.length)
        if len(data) != self.length or hashlib.sha256(data).hexdigest() != self.sha256:
            raise ValueError("archive member changed since inventory")
        return data


def read_archive(account: UUID, path: Path, expected_sha: str) -> dict[UUID, Original]:
    manifest = None
    originals: dict[UUID, Original] = {}
    with path.open("rb") as raw:
        if hashlib.file_digest(raw, "sha256").hexdigest() != expected_sha:
            raise ValueError(f"archive digest mismatch: {path}")
        raw.seek(0)
        with tarfile.open(fileobj=raw, mode="r:") as archive:
            for member in archive:
                if not member.isfile():
                    raise ValueError(f"unexpected non-file member: {member.name}")
                source = archive.extractfile(member)
                assert source is not None
                if member.name == "manifest.json" and manifest is None:
                    manifest = Manifest.model_validate_json(source.read())
                else:
                    image_id = UUID(member.name.removeprefix("images/"))
                    if member.name != f"images/{image_id}" or image_id in originals:
                        raise ValueError(f"invalid image member: {member.name}")
                    if not 0 < member.size <= MAX_AUTHORED_IMAGE_BYTES:
                        raise ValueError(f"invalid image size: {image_id}")
                    data = source.read()
                    validate_authored_image(data, None)
                    originals[image_id] = Original(
                        path, member.offset_data, len(data), hashlib.sha256(data).hexdigest()
                    )
            raw.seek(archive.offset)
            if raw.read(1024) != bytes(1024) or any(
                any(block) for block in iter(lambda: raw.read(65536), b"")
            ):
                raise ValueError("incomplete or trailing archive data")
    if (
        manifest is None
        or manifest.account_id != account
        or not (manifest.row_count == len(manifest.images) == len(originals))
    ):
        raise ValueError("archive account or count mismatch")
    declared = {row.id: (row.length, row.sha256) for row in manifest.images}
    if declared != {id: (row.length, row.sha256) for id, row in originals.items()}:
        raise ValueError("manifest differs from archive members")
    return {row.id: replace(originals[row.id], conflict=row.conflict) for row in manifest.images}


def reconcile(db: Session, account: UUID, inventory: dict[UUID, Original], repair: bool) -> int:
    if not db.scalar(text("SELECT 1 FROM users WHERE id=:id"), {"id": account}):
        raise ValueError("restored account does not exist")
    missing = []
    for image_id, original in inventory.items():
        try:
            image = images.get(db, account, image_id)
        except NotFoundError:
            if original.conflict:
                raise ValueError(
                    f"known image conflict absent from restored database: {image_id}"
                ) from None
            missing.append(image_id)
            continue
        if len(image.data) != original.length or image.sha256 != original.sha256:
            raise ValueError(f"original differs in restored database: {image_id}")
    if repair:
        for image_id in missing:
            images.put(db, account, image_id, inventory[image_id].read(), None)
        for image_id, original in inventory.items():
            image = images.get(db, account, image_id)
            if len(image.data) != original.length or image.sha256 != original.sha256:
                raise ValueError(f"restored original failed readback: {image_id}")
    return len(missing)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--account", type=UUID, required=True)
    parser.add_argument(
        "--archive", action="append", nargs=2, required=True, metavar=("SHA256", "TAR")
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--verify-archives", action="store_true")
    mode.add_argument("--repair", action="store_true")
    args = parser.parse_args()
    inventory: dict[UUID, Original] = {}
    for digest, path in args.archive:
        for image_id, row in read_archive(args.account, Path(path), digest).items():
            prior = inventory.setdefault(image_id, row)
            if (prior.length, prior.sha256) != (row.length, row.sha256):
                raise ValueError(f"original differs between frozen devices: {image_id}")
            if row.conflict:
                inventory[image_id] = row
    if args.verify_archives:
        print(
            json.dumps(
                {
                    "account": str(args.account),
                    "archives": len(args.archive),
                    "verified_images": len(inventory),
                    "known_conflicts": sum(row.conflict for row in inventory.values()),
                }
            )
        )
        return
    with Session(create_engine(os.environ["DATABASE_URL"])) as db:
        missing = reconcile(db, args.account, inventory, args.repair)
    print(
        json.dumps(
            {
                "account": str(args.account),
                "archives": len(args.archive),
                "images": len(inventory),
                "missing_before_repair": missing,
                "readback_verified": bool(args.repair),
            }
        )
    )


if __name__ == "__main__":
    main()
