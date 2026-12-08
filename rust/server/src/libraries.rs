use sqlx::PgPool;

use crate::{
    admission::VerifiedViewer,
    wire_gen::{LibraryOut, LibraryRole},
};

#[derive(sqlx::FromRow)]
struct Row {
    id: uuid::Uuid,
    name: String,
    is_default: bool,
    role: String,
    order_revision: i64,
    can_add_content: bool,
    can_manage: bool,
    can_delete: bool,
    can_transfer_ownership: bool,
    can_leave: bool,
}

pub(crate) enum ReadFailure {
    Database(sqlx::Error),
    InvalidRole,
    InvalidRevision,
}

pub(crate) async fn list_libraries(
    pool: &PgPool,
    viewer: VerifiedViewer,
) -> Result<Vec<LibraryOut>, ReadFailure> {
    sqlx::query_as::<_, Row>(
        "SELECT id, name, is_default, role, order_revision, can_add_content, can_manage,
                can_delete, can_transfer_ownership, can_leave
         FROM public.library_index($1, true) ORDER BY ordinal",
    )
    .bind(viewer.id())
    .fetch_all(pool)
    .await
    .map_err(ReadFailure::Database)?
    .into_iter()
    .map(|row| {
        let role = match row.role.as_str() {
            "admin" => LibraryRole::Admin,
            "member" => LibraryRole::Member,
            _ => return Err(ReadFailure::InvalidRole),
        };
        Ok(LibraryOut {
            id: row.id,
            name: row.name,
            is_default: row.is_default,
            role,
            order_revision: row
                .order_revision
                .try_into()
                .map_err(|_| ReadFailure::InvalidRevision)?,
            can_add_content: row.can_add_content,
            can_manage: row.can_manage,
            can_delete: row.can_delete,
            can_transfer_ownership: row.can_transfer_ownership,
            can_leave: row.can_leave,
        })
    })
    .collect()
}
