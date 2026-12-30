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
    /// Last real user interaction (Unix epoch milliseconds). Rust keeps this
    /// as the authority for the idle timeout, instead of trusting that the
    /// frontend watchdog is running.
    pub last_activity_ms: i64,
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

/// Pure session-death check. A "dead" session can only be recovered by
/// re-authentication (password). It does NOT include online JWT expiry by
/// itself: an active user with an expired JWT should refresh, and a network
/// failure during refresh must not lock the UI (network failure != expiry).
fn is_session_expired(info: &SessionInfo, now: i64) -> bool {
    if now >= info.last_activity_ms.saturating_add(IDLE_TIMEOUT_MS) {
        return true;
    }

    match info.session_expires_at {
        Some(cap) => now >= cap,
        None => false,
    }
}

fn bump_generation(state: &State<'_, AppState>) -> u64 {
    state
        .session_generation
        .fetch_add(1, Ordering::SeqCst)
        .saturating_add(1)
}

pub fn generation(state: &State<'_, AppState>) -> u64 {
    state.session_generation.load(Ordering::SeqCst)
}

/// Installs a fully authenticated session. The caller must hold
/// `session_transition`.
fn install_session_locked(
    state: &State<'_, AppState>,
    token: Option<String>,
    user: LoggedUser,
    expires_at: i64,
    session_expires_at: Option<i64>,
    last_activity_ms: i64,
) {
    *state.jws_token.lock().unwrap() = token;
    *state.user_data.lock().unwrap() = Some(user);
    *state.session.lock().unwrap() = Some(SessionInfo {
        expires_at,
        session_expires_at,
        last_activity_ms,
    });
    state.session_locked.store(false, Ordering::SeqCst);
    bump_generation(state);
}

pub fn set_logged_in_session(
    state: &State<'_, AppState>,
    token: String,
    user: LoggedUser,
    expires_at: i64,
    session_expires_at: i64,
) {
    let _transition = state.session_transition.lock().unwrap();
    let now = now_ms();

    install_session_locked(
        state,
        Some(token),
        user,
        expires_at,
        Some(session_expires_at),
        now,
    );
}

/// Applies the result of a token refresh only if no newer session transition
/// happened while the request was in flight. Preserves the real last activity,
/// so refreshing a token never extends the idle window.
pub fn apply_refreshed_session(
    state: &State<'_, AppState>,
    app: &AppHandle,
    expected_generation: u64,
    token: String,
    user: LoggedUser,
    expires_at: i64,
    session_expires_at: i64,
) -> bool {
    let _transition = state.session_transition.lock().unwrap();

    if generation(state) != expected_generation || state.session_locked.load(Ordering::SeqCst) {
        return false;
    }

    let now = now_ms();
    let last_activity_ms = state
        .session
        .lock()
        .unwrap()
        .as_ref()
        .map(|session| session.last_activity_ms)
        .unwrap_or(now)
        .min(now);

    // The user may have gone idle while the refresh was in flight. Never use a
    // refresh response to revive an already expired idle/absolute session.
    if now >= last_activity_ms.saturating_add(IDLE_TIMEOUT_MS) || now >= session_expires_at {
        lock_session_locked(state, app);
        return false;
    }

    install_session_locked(
        state,
        Some(token),
        user,
        expires_at,
        Some(session_expires_at),
        last_activity_ms,
    );
    true
}

/// Starts a local-only session for offline login.
///
/// Offline authentication has no JWT and no absolute limit: the session is
/// valid while the user keeps interacting, and expires after 15 idle minutes.
pub fn start_offline_session(state: &State<'_, AppState>, user: LoggedUser) {
    let _transition = state.session_transition.lock().unwrap();
    let now = now_ms();

    install_session_locked(
        state,
        None,
        user,
        now.saturating_add(IDLE_TIMEOUT_MS),
        None,
        now,
    );
}

/// Converts an online session into an offline one without asking for the
/// password again. The JWT and the absolute 8h cap cannot survive the switch,
/// so both are dropped and the remaining idle window is preserved.
pub fn convert_online_to_offline(state: &State<'_, AppState>, app: &AppHandle) {
    let _transition = state.session_transition.lock().unwrap();

    if state.user_data.lock().unwrap().is_none() {
        return;
    }

    let now = now_ms();
    let (last_activity_ms, expired) = {
        let session_guard = state.session.lock().unwrap();
        match session_guard.as_ref() {
            Some(info) => (
                info.last_activity_ms.min(now),
                is_session_expired(info, now),
            ),
            None => (now, state.session_locked.load(Ordering::SeqCst)),
        }
    };

    // Drop the online token in all cases (it cannot be used offline).
    *state.jws_token.lock().unwrap() = None;

    // Never convert an already-expired/locked session into a fresh offline one.
    // Lock instead of bypassing the idle/8h limit.
    if expired || state.session_locked.load(Ordering::SeqCst) {
        *state.session.lock().unwrap() = None;
        // lock_session_locked is idempotent (emits once). If it no-ops because
        // the session was already locked, still bump generation so stale token/
        // session metadata cannot be observed by an in-flight request.
        if !lock_session_locked(state, app) {
            bump_generation(state);
        }
        return;
    }

    let expires_at = last_activity_ms.saturating_add(IDLE_TIMEOUT_MS);
    *state.session.lock().unwrap() = Some(SessionInfo {
        expires_at,
        session_expires_at: None,
        last_activity_ms,
    });
    bump_generation(state);

    if now >= expires_at {
        lock_session_locked(state, app);
    }
}

/// Clears the access token/session expiry but deliberately keeps `user_data`,
/// so the router middleware does not redirect away from the current page while
/// the re-authentication modal is open. The caller must hold
/// `session_transition`.
fn lock_session_locked(state: &State<'_, AppState>, app: &AppHandle) -> bool {
    if state.user_data.lock().unwrap().is_none() {
        return false;
    }

    // Idempotent: only emit once even if several requests fail together.
    if state.session_locked.swap(true, Ordering::SeqCst) {
        return false;
    }

    *state.jws_token.lock().unwrap() = None;
    *state.session.lock().unwrap() = None;
    bump_generation(state);

    let _ = app.emit(SESSION_EXPIRED_EVENT, ());
    true
}

pub fn lock_session(state: &State<'_, AppState>, app: &AppHandle) {
    let _transition = state.session_transition.lock().unwrap();
    lock_session_locked(state, app);
}

/// Locks only if the failing request belongs to the current session. A late
/// 401 from a request sent before a re-login/refresh must not lock the newer
/// session.
pub fn lock_session_if_generation(
    state: &State<'_, AppState>,
    app: &AppHandle,
    expected_generation: u64,
) {
    let _transition = state.session_transition.lock().unwrap();

    if generation(state) != expected_generation {
        return;
    }

    lock_session_locked(state, app);
}

/// Full logout: clears credentials, session metadata and the locked flag.
pub fn clear_session(state: &State<'_, AppState>) {
    let _transition = state.session_transition.lock().unwrap();

    *state.jws_token.lock().unwrap() = None;
    *state.session.lock().unwrap() = None;
    *state.user_data.lock().unwrap() = None;
    state.session_locked.store(false, Ordering::SeqCst);
    bump_generation(state);
}

fn status_locked(state: &State<'_, AppState>) -> SessionStatus {
    let offline = is_offline(state);
    let locked = state.session_locked.load(Ordering::SeqCst);
    let info = state.session.lock().unwrap().clone();

    SessionStatus {
        locked,
        expires_at: info.as_ref().map(|s| s.expires_at),
        session_expires_at: info.as_ref().and_then(|s| s.session_expires_at),
        idle_timeout_ms: IDLE_TIMEOUT_MS,
        offline,
    }
}

pub fn status(state: &State<'_, AppState>) -> SessionStatus {
    let _transition = state.session_transition.lock().unwrap();
    status_locked(state)
}

/// Locks the session if the idle window or the absolute limit has elapsed.
/// The caller must hold `session_transition`.
fn enforce_locked(state: &State<'_, AppState>, app: &AppHandle) {
    if state.session_locked.load(Ordering::SeqCst) || state.user_data.lock().unwrap().is_none() {
        return;
    }

    let now = now_ms();
    let expired = match state.session.lock().unwrap().as_ref() {
        Some(info) => is_session_expired(info, now),
        None => true,
    };

    if expired {
        lock_session_locked(state, app);
    }
}

/// Public guard used before creating an authenticated API context or serving
/// offline data.
pub fn enforce_session(state: &State<'_, AppState>, app: &AppHandle) {
    let _transition = state.session_transition.lock().unwrap();
    enforce_locked(state, app);
}

/// True when offline data commands must be refused because the local session
/// is locked or idle/absolute-expired.
pub fn is_locked_or_expired(state: &State<'_, AppState>) -> bool {
    let _transition = state.session_transition.lock().unwrap();

    if state.session_locked.load(Ordering::SeqCst) || state.user_data.lock().unwrap().is_none() {
        return true;
    }

    let now = now_ms();
    match state.session.lock().unwrap().as_ref() {
        Some(info) => is_session_expired(info, now),
        None => true,
    }
}

/// Returns the current token together with the generation it belongs to.
pub fn current_token_and_generation(
    state: &State<'_, AppState>,
) -> Result<(String, u64), RustApiError> {
    let _transition = state.session_transition.lock().unwrap();

    if state.session_locked.load(Ordering::SeqCst) {
        return Err(RustApiError {
            code: 401,
            message: crate::ApiResponse {
                response: "Sessão expirada, faça login novamente.".to_string(),
                code: None,
                conflito: None,
            },
        });
    }

    match state.jws_token.lock().unwrap().clone() {
        Some(token) => Ok((token, generation(state))),
        None => Err(RustApiError {
            code: 403,
            message: crate::ApiResponse {
                response: "Usuario não autenticado".to_string(),
                code: None,
                conflito: None,
            },
        }),
    }
}

#[tauri::command]
pub fn get_session_status(state: State<'_, AppState>, app: AppHandle) -> SessionStatus {
    let _transition = state.session_transition.lock().unwrap();
    enforce_locked(&state, &app);
    status_locked(&state)
}

enum TouchOutcome {
    Done(SessionStatus),
    Refresh,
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
    let now = now_ms();

    let outcome = {
        let _transition = state.session_transition.lock().unwrap();

        if state.session_locked.load(Ordering::SeqCst) || state.user_data.lock().unwrap().is_none()
        {
            TouchOutcome::Done(status_locked(&state))
        } else {
            let offline = is_offline(&state);
            let mut lock_now = false;
            let mut needs_refresh = false;

            {
                let mut session_guard = state.session.lock().unwrap();
                match session_guard.as_mut() {
                    Some(info) => {
                        // Check expiry against the stored session FIRST. New
                        // input arriving after the idle/cap deadline must lock
                        // instead of refreshing the session back to life.
                        if is_session_expired(info, now)
                            || (!offline && state.jws_token.lock().unwrap().is_none())
                        {
                            lock_now = true;
                        } else {
                            let reported = last_activity_ms
                                .map(|timestamp| timestamp.min(now))
                                .unwrap_or(now);
                            let last_activity = info.last_activity_ms.max(reported).min(now);
                            info.last_activity_ms = last_activity;

                            if offline {
                                info.expires_at = last_activity.saturating_add(IDLE_TIMEOUT_MS);
                                info.session_expires_at = None;
                            } else {
                                needs_refresh =
                                    now >= info.expires_at.saturating_sub(REFRESH_THRESHOLD_MS);
                            }
                        }
                    }
                    None => lock_now = true,
                }
            }

            if lock_now {
                lock_session_locked(&state, &app);
                TouchOutcome::Done(status_locked(&state))
            } else if needs_refresh {
                TouchOutcome::Refresh
            } else {
                TouchOutcome::Done(status_locked(&state))
            }
        }
    };

    if let TouchOutcome::Done(status) = outcome {
        return Ok(status);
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

    match request_json::<LoginResponse>(
        request,
        "touch_session",
        &state,
        &app,
        ctx.session_generation,
    )
    .await
    {
        Ok(body) => {
            apply_refreshed_session(
                &state,
                &app,
                ctx.session_generation,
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

#[cfg(test)]
mod tests {
    use super::*;

    fn session(last_activity_ms: i64, session_expires_at: Option<i64>) -> SessionInfo {
        SessionInfo {
            expires_at: last_activity_ms + IDLE_TIMEOUT_MS,
            session_expires_at,
            last_activity_ms,
        }
    }

    #[test]
    fn idle_timeout_expires_exactly_at_the_limit() {
        let info = session(1_000, None);

        assert!(!is_session_expired(&info, 1_000 + IDLE_TIMEOUT_MS - 1));
        assert!(is_session_expired(&info, 1_000 + IDLE_TIMEOUT_MS));
        assert!(is_session_expired(&info, 1_000 + IDLE_TIMEOUT_MS + 1));
    }

    #[test]
    fn absolute_cap_expires_even_with_recent_activity() {
        let now = 5_000_000;
        let info = session(now, Some(now + 1_000));

        assert!(!is_session_expired(&info, now + 999));
        assert!(is_session_expired(&info, now + 1_000));
    }

    #[test]
    fn offline_session_has_no_absolute_cap() {
        let info = session(1_000, None);
        assert!(!is_session_expired(&info, 1_000 + IDLE_TIMEOUT_MS - 1));
    }
}
