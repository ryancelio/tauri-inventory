use serde::Serialize;
use std::sync::atomic::Ordering;
use tauri::{AppHandle, Emitter, State};

use crate::{
    database::{is_offline, request_json, ApiCtx},
    log::log_to_default,
    models::usuarios::{LoggedUser, LoginResponse},
    AppState, RustApiError,
};

/// How long a session may stay idle before the UI is locked.
pub const IDLE_TIMEOUT_MS: i64 = 15 * 60 * 1000;

/// How close to expiry the current token may get before a refresh is attempted.
/// Refresh is throttled by only doing it near expiry instead of on every action.
pub const REFRESH_THRESHOLD_MS: i64 = 5 * 60 * 1000;

pub const SESSION_EXPIRED_EVENT: &str = "SESSION://expired";

#[derive(Clone, Debug)]
pub struct SessionInfo {
    /// Expiry of the current access token (online) or idle window (offline),
    /// in Unix epoch milliseconds.
    pub expires_at: i64,
    /// Absolute session limit (Unix epoch milliseconds). Online sessions cap
    /// at 8 hours; offline sessions have no absolute limit and use `None`.
    pub session_expires_at: Option<i64>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SessionStatus {
    pub locked: bool,
    pub expires_at: Option<i64>,
    pub session_expires_at: Option<i64>,
    pub idle_timeout_ms: i64,
    pub offline: bool,
}

pub fn now_ms() -> i64 {
    chrono::Utc::now().timestamp_millis()
}

pub fn set_logged_in_session(
    state: &State<'_, AppState>,
    token: String,
    user: LoggedUser,
    expires_at: i64,
    session_expires_at: i64,
) {
    *state.jws_token.lock().unwrap() = Some(token);
    *state.user_data.lock().unwrap() = Some(user);
    *state.session.lock().unwrap() = Some(SessionInfo {
        expires_at,
        session_expires_at: Some(session_expires_at),
    });
    state.session_locked.store(false, Ordering::Relaxed);
}

/// Starts a local-only session for offline login.
///
/// Offline authentication has no JWT and no absolute limit: the session is
/// valid while the user keeps interacting, and expires after 15 idle minutes.
pub fn start_offline_session(state: &State<'_, AppState>, user: LoggedUser) {
    *state.jws_token.lock().unwrap() = None;
    *state.user_data.lock().unwrap() = Some(user);
    *state.session.lock().unwrap() = Some(SessionInfo {
        expires_at: now_ms() + IDLE_TIMEOUT_MS,
        session_expires_at: None,
    });
    state.session_locked.store(false, Ordering::Relaxed);
}

/// Clears the access token/session expiry but deliberately keeps `user_data`,
/// so the router middleware does not redirect away from the current page while
/// the re-authentication modal is open.
pub fn lock_session(state: &State<'_, AppState>, app: &AppHandle) {
    let has_user = state.user_data.lock().unwrap().is_some();
    if !has_user {
        return;
    }

    // Idempotent: only emit once even if several requests fail together.
    if state.session_locked.swap(true, Ordering::Relaxed) {
        return;
    }

    *state.jws_token.lock().unwrap() = None;
    *state.session.lock().unwrap() = None;

    let _ = app.emit(SESSION_EXPIRED_EVENT, ());
}

/// Full logout: clears credentials, session metadata and the locked flag.
pub fn clear_session(state: &State<'_, AppState>) {
    *state.jws_token.lock().unwrap() = None;
    *state.session.lock().unwrap() = None;
    state.session_locked.store(false, Ordering::Relaxed);
}

pub fn status(state: &State<'_, AppState>) -> SessionStatus {
    let offline = is_offline(state);
    let locked = state.session_locked.load(Ordering::Relaxed);
    let info = state.session.lock().unwrap().clone();

    SessionStatus {
        locked,
        expires_at: info.as_ref().map(|s| s.expires_at),
        session_expires_at: info.as_ref().and_then(|s| s.session_expires_at),
        idle_timeout_ms: IDLE_TIMEOUT_MS,
        offline,
    }
}

#[tauri::command]
pub fn get_session_status(state: State<'_, AppState>) -> SessionStatus {
    status(&state)
}

/// Called by the frontend to confirm user activity.
///
/// It only performs a network refresh when the token is within
/// [`REFRESH_THRESHOLD_MS`] of expiring. Network failures are deliberately
/// swallowed: being offline is not the same as an expired session.
#[tauri::command]
pub async fn touch_session(
    state: State<'_, AppState>,
    app: AppHandle,
    last_activity_ms: Option<i64>,
) -> Result<SessionStatus, RustApiError> {
    if state.session_locked.load(Ordering::Relaxed) {
        return Ok(status(&state));
    }

    let now = now_ms();

    if is_offline(&state) {
        // Offline sessions have no token to refresh. The frontend sends its
        // last real interaction timestamp so the local idle deadline stays
        // aligned with what the user actually did; an input arriving after the
        // window has elapsed must lock instead of resurrecting the session.
        let (expired, new_expires_at) = match last_activity_ms {
            Some(ts) => {
                let last_activity = ts.min(now);
                (
                    last_activity + IDLE_TIMEOUT_MS <= now,
                    last_activity + IDLE_TIMEOUT_MS,
                )
            }
            None => {
                let session = state.session.lock().unwrap();
                (
                    session
                        .as_ref()
                        .map(|s| now >= s.expires_at)
                        .unwrap_or(false),
                    now + IDLE_TIMEOUT_MS,
                )
            }
        };

        if expired {
            lock_session(&state, &app);
            return Ok(status(&state));
        }

        {
            let mut session = state.session.lock().unwrap();
            if let Some(info) = session.as_mut() {
                info.expires_at = new_expires_at;
                info.session_expires_at = None;
            }
        }

        return Ok(status(&state));
    }

    let needs_refresh = {
        let session = state.session.lock().unwrap();
        match session.as_ref() {
            Some(info) => now >= info.expires_at - REFRESH_THRESHOLD_MS,
            None => false,
        }
    };

    if !needs_refresh {
        return Ok(status(&state));
    }

    if state.jws_token.lock().unwrap().is_none() {
        lock_session(&state, &app);
        return Ok(status(&state));
    }

    let ctx = match ApiCtx::new(&app, &state) {
        Ok(ctx) => ctx,
        Err(e) => {
            let _ = log_to_default(&app, &format!("[touch_session] {}", e.message.response)).await;
            return Ok(status(&state));
        }
    };

    let request = state
        .http_client
        .post(ctx.url("/refresh"))
        .bearer_auth(ctx.token);

    match request_json::<LoginResponse>(request, "touch_session", &state, &app).await {
        Ok(body) => {
            set_logged_in_session(
                &state,
                body.token,
                body.user,
                body.expires_at,
                body.session_expires_at,
            );
        }
        Err(e) => {
            // A 401 is handled centrally by `request_json` (locks the session
            // and emits the event). Other errors (network, 5xx) must not lock.
            if e.code != 401 {
                let _ = log_to_default(
                    &app,
                    &format!("[touch_session] refresh failed: {}", e.message.response),
                )
                .await;
            }
        }
    }

    Ok(status(&state))
}

/// Explicitly locks the session when the frontend idle timer fires.
#[tauri::command]
pub fn expire_session(state: State<'_, AppState>, app: AppHandle) {
    lock_session(&state, &app);
}
