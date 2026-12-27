//! Per-account encrypted snapshots. The API never receives a file key in the clear.
use crate::{
    contract::{DownloadChunk, SyncAccount, SyncFile, SyncHead, SyncRead, SyncWrite, UploadChunk},
    error::AuthError,
    session::Session,
    storage::{Chunk, Storage, Upload},
};
use axum::{Json, extract::State, http::StatusCode};
use data_encoding::BASE64;
use sqlx::{PgConnection, PgPool};
use uuid::Uuid;

fn check(session: &Session, account: &SyncAccount) -> Result<(), AuthError> {
    // A different tab may have changed the session cookie since unlock.
    if account.owner != session.user_id {
        return Err(AuthError::Unauthorized);
    }
    if account.account_key_version != session.account_key_version {
        return Err(AuthError::StaleKey);
    }
    Ok(())
}

pub(crate) async fn list_sync_files(
    session: Session,
    State(db): State<PgPool>,
    Json(account): Json<SyncAccount>,
) -> Result<Json<Vec<SyncHead>>, AuthError> {
    check(&session, &account)?;
    Ok(Json(sqlx::query_as!(SyncHead,
        "SELECT id, revision, generation FROM agrat.files WHERE owner = $1 AND account_key_version = $2 ORDER BY id",
        session.user_id, session.account_key_version
    ).fetch_all(&db).await?))
}

pub(crate) async fn read_sync_file(
    session: Session,
    State(db): State<PgPool>,
    Json(read): Json<SyncRead>,
) -> Result<Json<SyncFile>, AuthError> {
    check(&session, &read.account)?;
    let row = sqlx::query!(
        "SELECT revision, generation, locked_key, payload FROM agrat.files WHERE owner = $1 AND id = $2 AND account_key_version = $3",
        session.user_id, read.id, session.account_key_version
    ).fetch_optional(&db).await?.ok_or(AuthError::NotFound)?;
    Ok(Json(SyncFile {
        head: SyncHead {
            id: read.id,
            revision: row.revision,
            generation: row.generation,
        },
        locked_key: BASE64.encode(&row.locked_key),
        payload: BASE64.encode(&row.payload),
    }))
}

pub(crate) async fn write_sync_file(
    session: Session,
    State(db): State<PgPool>,
    State(storage): State<Storage>,
    Json(write): Json<SyncWrite>,
) -> Result<StatusCode, AuthError> {
    check(&session, &write.account)?;
    let SyncFile {
        head,
        locked_key,
        payload,
    } = write.file;
    let decode = |s: String| {
        BASE64
            .decode(s.as_bytes())
            .map_err(|_| AuthError::InvalidInput)
    };
    let key = decode(locked_key)?;
    let data = decode(payload)?;
    if key.len() != 61 || key[0] != 1 || !(41..=4194304).contains(&data.len()) || data[0] != 1 {
        return Err(AuthError::InvalidInput);
    }

    // Serialize creation and replacement with account key changes, including when
    // there is no file row yet. Check the key again inside this transaction.
    let mut tx = db.begin().await?;
    let owner = session.user_id;
    let version = sqlx::query_scalar!(
        "SELECT account_key_version FROM agrat.users WHERE id = $1 FOR UPDATE",
        owner
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(AuthError::Unauthorized)?;
    if version != write.account.account_key_version {
        return Err(AuthError::StaleKey);
    }
    let upload = sqlx::query_as!(
        Upload,
        "SELECT upload_id, chunks FROM agrat.uploads WHERE owner=$1 AND file_id=$2",
        owner,
        head.id
    )
    .fetch_optional(&mut *tx)
    .await?;
    // A deleted file may have been uploaded completely, partly or not at all.
    if !write.deleted && upload.as_ref().map(|u| u.chunks) != write.chunks {
        return Err(AuthError::RevisionConflict);
    }
    let current = sqlx::query!(
        "SELECT revision, generation, locked_key FROM agrat.files WHERE owner = $1 AND id = $2",
        owner,
        head.id
    )
    .fetch_optional(&mut *tx)
    .await?;
    if let Some(row) = &current {
        if key != row.locked_key {
            return Err(AuthError::RevisionConflict);
        }
        if head.revision == row.revision && head.generation == row.generation {
            // An acknowledgement was lost. Never replace the stored bytes on retry.
            tx.commit().await?;
            return Ok(StatusCode::NO_CONTENT);
        }
    }
    if write.previous != current.as_ref().map(|r| r.revision)
        || head.generation.checked_sub(1) != Some(current.map_or(0, |r| r.generation))
        || write.previous == Some(head.revision)
    {
        return Err(AuthError::RevisionConflict);
    }
    sqlx::query!(
        "INSERT INTO agrat.files (owner,id,account_key_version,revision,generation,locked_key,payload)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (owner,id) DO UPDATE SET revision = EXCLUDED.revision,
            generation = EXCLUDED.generation, payload = EXCLUDED.payload",
        owner, head.id, version, head.revision, head.generation, key, data
    ).execute(&mut *tx).await?;
    if write.deleted {
        sqlx::query!(
            "DELETE FROM agrat.uploads WHERE owner=$1 AND file_id=$2",
            owner,
            head.id
        )
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    if write.deleted {
        storage.delete_uploads(upload.into_iter().collect());
    }
    Ok(StatusCode::NO_CONTENT)
}

pub(crate) async fn progress_chunk(
    session: Session,
    State(db): State<PgPool>,
    Json(read): Json<SyncRead>,
) -> Result<Json<i32>, AuthError> {
    check(&session, &read.account)?;
    Ok(Json(
        sqlx::query_scalar!(
            "SELECT chunks FROM agrat.uploads WHERE owner=$1 AND file_id=$2",
            session.user_id,
            read.id
        )
        .fetch_optional(&db)
        .await?
        .unwrap_or(0),
    ))
}

/// Locks the account, checks that `request` is the next chunk of an unpublished
/// file and returns the upload it belongs to, if one has started.
async fn next_chunk(
    tx: &mut PgConnection,
    owner: Uuid,
    request: &UploadChunk,
) -> Result<Option<Uuid>, AuthError> {
    let version = sqlx::query_scalar!(
        "SELECT account_key_version FROM agrat.users WHERE id=$1 FOR UPDATE",
        owner
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(AuthError::Unauthorized)?;
    if version != request.account.account_key_version {
        return Err(AuthError::StaleKey);
    }
    if sqlx::query_scalar!(
        "SELECT id FROM agrat.files WHERE owner=$1 AND id=$2",
        owner,
        request.id
    )
    .fetch_optional(&mut *tx)
    .await?
    .is_some()
    {
        return Err(AuthError::RevisionConflict);
    }
    let upload = sqlx::query!(
        "SELECT upload_id,chunks FROM agrat.uploads WHERE owner=$1 AND file_id=$2",
        owner,
        request.id
    )
    .fetch_optional(&mut *tx)
    .await?;
    if request.index != upload.as_ref().map_or(0, |u| u.chunks) {
        return Err(AuthError::RevisionConflict);
    }
    Ok(upload.map(|u| u.upload_id))
}

/// Counts a stored chunk, unless the account or upload changed while it was sent.
async fn record_chunk(
    db: &PgPool,
    owner: Uuid,
    request: &UploadChunk,
    started: Option<Uuid>,
    upload_id: Uuid,
) -> Result<i32, AuthError> {
    let mut tx = db.begin().await?;
    if next_chunk(&mut tx, owner, request).await? != started {
        return Err(AuthError::RevisionConflict);
    }
    let next = request.index + 1;
    sqlx::query!(
        "INSERT INTO agrat.uploads(owner,file_id,upload_id,chunks) VALUES($1,$2,$3,$4)
        ON CONFLICT(owner,file_id) DO UPDATE SET chunks=EXCLUDED.chunks",
        owner,
        request.id,
        upload_id,
        next
    )
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(next)
}

pub(crate) async fn upload_chunk(
    session: Session,
    State(db): State<PgPool>,
    State(storage): State<Storage>,
    Json(request): Json<UploadChunk>,
) -> Result<Json<i32>, AuthError> {
    check(&session, &request.account)?;
    let bytes = BASE64
        .decode(request.payload.as_bytes())
        .map_err(|_| AuthError::InvalidInput)?;
    if !(0..32).contains(&request.index) || !(41..=1048617).contains(&bytes.len()) || bytes[0] != 1
    {
        return Err(AuthError::InvalidInput);
    }
    let owner = session.user_id;
    let mut tx = db.begin().await?;
    let started = next_chunk(&mut tx, owner, &request).await?;
    tx.commit().await?;

    // Hold no connection or lock while S3 is slow. A retry sends the same
    // ciphertext, so writing a chunk twice is harmless.
    let upload_id = started.unwrap_or_else(Uuid::new_v4);
    let chunk = Chunk {
        upload_id,
        index: request.index as u32,
    };
    storage
        .put(chunk, bytes)
        .await
        .map_err(|_| AuthError::Internal)?;
    let recorded = record_chunk(&db, owner, &request, started, upload_id).await;
    if recorded.is_err() {
        // Account deletion or a competing first chunk can leave this one unreferenced.
        let current = sqlx::query_scalar!(
            "SELECT upload_id FROM agrat.uploads WHERE owner=$1 AND file_id=$2",
            owner,
            request.id
        )
        .fetch_optional(&db)
        .await?;
        if current != Some(upload_id) && storage.delete(chunk).await.is_err() {
            eprintln!("Failed to remove an encrypted upload chunk");
        }
    }
    Ok(Json(recorded?))
}

pub(crate) async fn download_chunk(
    session: Session,
    State(db): State<PgPool>,
    State(storage): State<Storage>,
    Json(request): Json<DownloadChunk>,
) -> Result<Json<String>, AuthError> {
    check(&session, &request.account)?;
    let upload_id=sqlx::query_scalar!("SELECT u.upload_id FROM agrat.uploads u JOIN agrat.files f ON f.owner=u.owner AND f.id=u.file_id
        WHERE u.owner=$1 AND u.file_id=$2 AND $3 >= 0 AND $3 < u.chunks AND f.account_key_version=$4",
        session.user_id,request.id,request.index,session.account_key_version)
        .fetch_optional(&db).await?.ok_or(AuthError::NotFound)?;
    let bytes = storage
        .read(Chunk {
            upload_id,
            index: request.index as u32,
        })
        .await
        .map_err(|_| AuthError::Internal)?;
    Ok(Json(BASE64.encode(&bytes)))
}
