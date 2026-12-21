"use client";

import { useEffect, type ReactNode } from "react";

/** A side drawer or a centred dialog over a dimmed page. Esc or a click outside closes it. */
export function Overlay({ kind = "drawer", wide, label, onClose, children }: { kind?: "drawer" | "modal"; wide?: boolean; label: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className={kind === "drawer" ? "drawer" : `modal ${wide ? "modal--wide" : ""}`} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </>
  );
}

export function CloseX({ onClick }: { onClick: () => void }) {
  return <button type="button" className="x" onClick={onClick} aria-label="Close">×</button>;
}
