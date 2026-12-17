import React, { useState } from "react";
import ToastProvider from "./context/Toast/ToastContext";
import SessionGuard from "./context/SessionGuard";

export default function App({ children }: React.PropsWithChildren) {
  const [sessionLocked, setSessionLocked] = useState(false);

  return (
    <main
      className="isolate"
      // onContextMenu={(e) => e.preventDefault()}
    >
      <ToastProvider>
        {/* Prevent tabbing/clicking into the app while the re-login modal is open. */}
        <div className="contents" inert={sessionLocked}>
          {children}
        </div>
        <SessionGuard
          locked={sessionLocked}
          onLockedChange={setSessionLocked}
        />
      </ToastProvider>
    </main>
  );
}
