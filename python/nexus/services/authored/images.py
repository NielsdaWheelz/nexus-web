"""Immutable private originals. The note and its text outbox carry only the image id."""

from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.db.session import transaction
from nexus.errors import ApiErrorCode, ConflictError, NotFoundError
from nexus.services.image_validation import ValidatedImage, validate_authored_image


def put(db: Session, account: UUID, image_id: UUID, data: bytes, mime: str | None) -> None:
    image = validate_authored_image(data, mime)
    key = {"account": account, "id": image_id}
    with transaction(db):
        inserted = db.scalar(
            text("""INSERT INTO authored_images(account_id,id,mime,width,height,bytes)
                    VALUES (:account,:id,:mime,:width,:height,:data)
                    ON CONFLICT (account_id,id) DO NOTHING RETURNING id"""),
            dict(key, mime=image.content_type, width=image.width, height=image.height, data=data),
        )
        if inserted is None and not db.scalar(
            text("SELECT bytes=:data FROM authored_images WHERE account_id=:account AND id=:id"),
            dict(key, data=data),
        ):
            raise ConflictError(
                ApiErrorCode.E_AUTHORED_IMAGE_CONFLICT, "Image id already has other bytes"
            )


def get(db: Session, account: UUID, image_id: UUID) -> ValidatedImage:
    row = db.execute(
        text(
            "SELECT mime,bytes,width,height FROM authored_images WHERE account_id=:account AND id=:id"
        ),
        {"account": account, "id": image_id},
    ).one_or_none()
    if row is None:
        raise NotFoundError()
    return ValidatedImage(bytes(row.bytes), row.mime, row.width, row.height)
