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
    mutable: bool,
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
        "SELECT l.id, l.name, l.is_default, l.role, l.order_revision,
                owner_caps.can_delete AS mutable, l.can_add_content, l.can_manage,
                l.can_delete, l.can_transfer_ownership, l.can_leave
         FROM public.library_index($1, true) l
         CROSS JOIN LATERAL public.library_capabilities(
             l.is_default, l.system_key IS NOT NULL, is_owner => true, is_admin => true
         ) owner_caps
         ORDER BY l.ordinal",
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
            mutable: row.mutable,
            can_add_content: row.can_add_content,
            can_manage: row.can_manage,
            can_delete: row.can_delete,
            can_transfer_ownership: row.can_transfer_ownership,
            can_leave: row.can_leave,
        })
    })
    .collect()
}
