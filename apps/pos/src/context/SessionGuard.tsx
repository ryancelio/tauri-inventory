import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { listen } from "@tauri-apps/api/event";
import { AlertCircle, Eye, EyeOff, Loader2, LockKeyhole, LogOut, User } from "lucide-react";
import type { UsuarioLogado } from "@tauri-inventory/types";
import {
  apiLogOut,
  apiLogin,
  expireSession,
  getSessionStatus,
  getUserData,
  touchSession,
  type SessionStatus,
} from "../api/apiHelper";
import { router } from "../Routes/Routers/routes";

/** How long the user may be idle before the UI locks. */
const DEFAULT_IDLE_TIMEOUT_MS = 15 * 60 * 1000;
/** Don't update the activity timestamp more than once per second. */
const ACTIVITY_SAMPLE_MS = 1_000;
/** Don't ask Rust to refresh/record activity more than this often. */
const TOUCH_THROTTLE_MS = 5_000;
const WATCHDOG_INTERVAL_MS = 30_000;
/** Refresh proactively when the token is this close to expiring (matches Rust). */
const REFRESH_MARGIN_MS = 5 * 60 * 1000;
const SYNC_INTERVAL_MS = 5_000;

const ACTIVITY_EVENTS: (keyof WindowEventMap)[] = [
  "pointerdown",
  "mousedown",
  "mousemove",
  "keydown",
  "touchstart",
  "scroll",
  "wheel",
];

interface SessionGuardProps {
  locked: boolean;
  onLockedChange: (locked: boolean) => void;
}

function getErrorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const maybe = error as {
      message?: { response?: string } | string;
    };
    if (typeof maybe.message === "string") return maybe.message;
    if (maybe.message?.response) return maybe.message.response;
  }
  return "Não foi possível autenticar. Tente novamente.";
}

/**
 * Global session watcher and blocking re-authentication modal.
 *
 * Mounted at the application root so it stays above every route and modal.
 * It never navigates: pending edits and the current page remain mounted while
 * the user re-authenticates.
 */
export default function SessionGuard({
  locked,
  onLockedChange,
}: SessionGuardProps) {
  const [user, setUser] = useState<UsuarioLogado | null>(null);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const userRef = useRef<UsuarioLogado | null>(null);
  const lockedRef = useRef(locked);
  const lastActivityRef = useRef(Date.now());
  const lastTouchRef = useRef(0);
  const touchInFlightRef = useRef(false);
  const watchdogInFlightRef = useRef(false);
  const idleTimeoutRef = useRef(DEFAULT_IDLE_TIMEOUT_MS);
  // Incremented on lock/unlock/relogin so late async responses from the
  // previous session state cannot re-lock a freshly authenticated session.
  const sessionEpochRef = useRef(0);

  userRef.current = user;
  lockedRef.current = locked;

  const lockUi = useCallback(() => {
    lockedRef.current = true;
    onLockedChange(true);
  }, [onLockedChange]);

  const applyStatus = useCallback(
    (status: SessionStatus) => {
      if (status.idleTimeoutMs > 0) {
        idleTimeoutRef.current = status.idleTimeoutMs;
      }
      if (status.locked) lockUi();
    },
    [lockUi],
  );

  // Keep the user in sync so the modal can render the username and so a
  // fresh login starts the activity clock immediately.
  const syncSession = useCallback(async () => {
    const epoch = sessionEpochRef.current;
    try {
      const [currentUser, status] = await Promise.all([
        getUserData(),
        getSessionStatus(),
      ]);

      if (sessionEpochRef.current !== epoch) return;

      const previousUser = userRef.current;
      const userChanged = currentUser?.id !== previousUser?.id;
      if (currentUser && userChanged) {
        lastActivityRef.current = Date.now();
        lastTouchRef.current = 0;
      }

      if (userChanged) {
        setUser(currentUser);
      }
      applyStatus(status);

      if (!currentUser) {
        lockedRef.current = false;
        onLockedChange(false);
      }
    } catch (e) {
      console.error("Falha ao sincronizar sessão:", e);
    }
  }, [applyStatus, onLockedChange]);

  useEffect(() => {
    void syncSession();
    const interval = window.setInterval(() => {
      void syncSession();
    }, SYNC_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [syncSession]);

  // Rust emits this whenever a request receives a 401 or the local session
  // expires. Verify the current status instead of trusting the event alone so
  // a late event from an old session cannot re-lock a freshly re-auth session.
  useEffect(() => {
    let active = true;
    let unlisten: (() => void) | undefined;

    (async () => {
      unlisten = await listen("SESSION://expired", () => {
        if (!active) return;
        const epoch = sessionEpochRef.current;
        void getSessionStatus()
          .then((status) => {
            if (!active || sessionEpochRef.current !== epoch) return;
            applyStatus(status);
            if (!status.locked) return;

            // Make sure the modal has a username even if the initial sync was
            // still in flight when the session expired.
            return getUserData().then((currentUser) => {
              if (!active || sessionEpochRef.current !== epoch || !currentUser) return;
              userRef.current = currentUser;
              setUser(currentUser);
            });
          })
          .catch((e) => {
            console.error("Falha ao processar expiração de sessão:", e);
          });
      });
    })();

    return () => {
      active = false;
      unlisten?.();
    };
  }, [applyStatus]);

  // Real user input only. Route changes and background API calls do not count.
  useEffect(() => {
    const recordActivity = () => {
      if (!userRef.current || lockedRef.current) return;

      const now = Date.now();
      if (now - lastActivityRef.current < ACTIVITY_SAMPLE_MS) return;

      // Input arriving after the idle window has elapsed must not revive the
      // session. Lock immediately instead of waiting for the next tick.
      if (now - lastActivityRef.current >= idleTimeoutRef.current) {
        lockUi();
        void expireSession().catch(() => {});
        return;
      }

      lastActivityRef.current = now;

      if (now - lastTouchRef.current < TOUCH_THROTTLE_MS) return;
      if (touchInFlightRef.current) return;

      lastTouchRef.current = now;
      touchInFlightRef.current = true;
      const epoch = sessionEpochRef.current;
      touchSession(now)
        .then((status) => {
          if (sessionEpochRef.current !== epoch) return;
          applyStatus(status);
        })
        .catch(() => {
          // Network failures must not lock the session.
        })
        .finally(() => {
          touchInFlightRef.current = false;
        });
    };

    for (const type of ACTIVITY_EVENTS) {
      window.addEventListener(type, recordActivity, {
        passive: true,
        capture: true,
      });
    }

    return () => {
      for (const type of ACTIVITY_EVENTS) {
        window.removeEventListener(type, recordActivity, { capture: true });
      }
    };
  }, [applyStatus, lockUi]);

  // Idle watchdog + near-expiry refresh. Keeps the token alive while there is
  // recent activity, and locks exactly when the idle timeout is reached.
  useEffect(() => {
    let cancelled = false;

    const tick = async () => {
      if (
        cancelled ||
        watchdogInFlightRef.current ||
        !userRef.current ||
        lockedRef.current
      ) {
        return;
      }

      watchdogInFlightRef.current = true;
      const epoch = sessionEpochRef.current;
      try {
        const status = await getSessionStatus();
        if (
          cancelled ||
          sessionEpochRef.current !== epoch ||
          !userRef.current ||
          lockedRef.current
        ) {
          return;
        }

        applyStatus(status);
        if (status.locked) return;

        const now = Date.now();
        if (now - lastActivityRef.current >= idleTimeoutRef.current) {
          lockUi();
          await expireSession().catch(() => {});
          return;
        }

        // Online only: offline sessions have no JWT to refresh. Calling
        // touch_session from the watchdog when idle would also be noisy and
        // must never extend an idle session without real user input.
        if (
          !status.offline &&
          status.expiresAt !== null &&
          now >= status.expiresAt - REFRESH_MARGIN_MS
        ) {
          const fresh = await touchSession(lastActivityRef.current);
          if (!cancelled && sessionEpochRef.current === epoch) {
            applyStatus(fresh);
          }
        }
      } catch (e) {
        console.error("Falha ao verificar sessão:", e);
      } finally {
        watchdogInFlightRef.current = false;
      }
    };

    const interval = window.setInterval(() => {
      void tick();
    }, WATCHDOG_INTERVAL_MS);

    const onFocus = () => {
      void tick();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [applyStatus, lockUi]);

  const wasLockedRef = useRef(locked);
  useEffect(() => {
    if (wasLockedRef.current === locked) return;
    wasLockedRef.current = locked;
    sessionEpochRef.current += 1;
    if (locked) {
      setPassword("");
      setError(null);
      setShowPassword(false);
    } else {
      lastActivityRef.current = Date.now();
      lastTouchRef.current = 0;
    }
  }, [locked]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || submitting || loggingOut) return;

    if (!password) {
      setError("Digite sua senha para continuar.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const loggedUser = await apiLogin(user.usuario, password);
      setUser(loggedUser);
      userRef.current = loggedUser;
      setPassword("");
      setShowPassword(false);
      lastActivityRef.current = Date.now();
      lastTouchRef.current = 0;
      sessionEpochRef.current += 1;
      lockedRef.current = false;
      onLockedChange(false);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (!user || submitting || loggingOut) return;
    setLoggingOut(true);
    setError(null);
    try {
      await apiLogOut();
    } catch (e) {
      console.error("Falha ao sair da sessão expirada:", e);
      // Continue with local cleanup/navigation so the user is not stuck.
    } finally {
      sessionEpochRef.current += 1;
      setUser(null);
      userRef.current = null;
      setPassword("");
      setShowPassword(false);
      lockedRef.current = false;
      onLockedChange(false);
      setLoggingOut(false);
      await router.navigate("/", { replace: true });
    }
  };

  if (!locked || !user) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-lock-title"
      className="fixed inset-0 z-1000 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
      onContextMenu={(e) => {
        if (e.target === e.currentTarget) e.preventDefault();
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <div className="mb-1 flex size-14 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <LockKeyhole className="size-7" />
          </div>
          <h1
            id="session-lock-title"
            className="text-2xl font-bold tracking-tight text-slate-800"
          >
            Sessão bloqueada
          </h1>
          <p className="text-sm leading-relaxed text-slate-500">
            Por segurança, sua sessão foi bloqueada devido a inatividade. Digite sua senha para
            continuar de onde parou.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative flex flex-col">
            <div className="relative flex items-center">
              <div className="pointer-events-none absolute left-3.5 text-slate-400">
                <User className="size-5" />
              </div>
              <input
                id="session-usuario"
                type="text"
                value={user.usuario}
                readOnly
                disabled
                aria-label="Usuário"
                className="w-full rounded-xl border border-slate-200 bg-slate-100 py-3 pr-4 pl-11 text-slate-500"
              />
              <label
                htmlFor="session-usuario"
                className="pointer-events-none absolute left-11 -translate-y-6 bg-white px-1 text-[13px] font-semibold text-slate-500"
              >
                Usuário
              </label>
            </div>
          </div>

          <div className="relative flex flex-col">
            <div className="relative flex items-center">
              <div className="pointer-events-none absolute left-3.5 text-slate-400">
                <LockKeyhole className="size-5" />
              </div>
              <input
                id="session-senha"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
                disabled={submitting || loggingOut}
                autoFocus
                autoComplete="current-password"
                placeholder=" "
                aria-label="Senha"
                aria-invalid={!!error}
                className={`peer w-full rounded-xl border bg-slate-50/50 py-3 pr-11 pl-11 text-slate-800 transition-all focus:bg-white focus:outline-none disabled:opacity-60 ${
                  error
                    ? "border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-500/20"
                    : "border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                }`}
              />
              <label
                htmlFor="session-senha"
                className={`pointer-events-none absolute left-11 px-1 text-xs font-semibold transition-all duration-150 peer-focus:-translate-y-6 peer-focus:bg-white ${
                  password.length > 0
                    ? "-translate-y-6 bg-white text-slate-500"
                    : "text-slate-400"
                } ${error ? "peer-focus:text-red-500" : "peer-focus:text-blue-600"}`}
              >
                Senha
              </label>
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                tabIndex={-1}
                disabled={submitting || loggingOut}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                className="absolute right-3.5 text-slate-400 hover:text-slate-600 focus:outline-none disabled:opacity-60"
              >
                {showPassword ? (
                  <EyeOff className="size-5" />
                ) : (
                  <Eye className="size-5" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-600">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-500" />
              <span className="leading-relaxed font-medium">{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || loggingOut}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 font-semibold text-white shadow-md shadow-blue-500/20 transition-all hover:bg-blue-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {submitting ? (
              <>
                <Loader2 className="size-5 animate-spin" />
                <span>Entrando...</span>
              </>
            ) : (
              <span>Entrar novamente</span>
            )}
          </button>
        </form>

        <div className="mt-4 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={submitting || loggingOut}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-2.5 font-medium text-slate-700 transition-all hover:bg-slate-50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {loggingOut ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>Saindo...</span>
              </>
            ) : (
              <>
                <LogOut className="size-4" />
                <span>Sair e ir para login</span>
              </>
            )}
          </button>
        </div>

        <p className="mt-4 text-center text-xs text-slate-400">
          Entrar novamente mantém seus dados não salvos nesta tela. Sair descarta a sessão atual.
        </p>
      </div>
    </div>,
    document.body,
  );
}
