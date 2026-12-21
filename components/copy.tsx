"use client";

import { useState } from "react";
import { useToast } from "./toast";

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const toast = useToast();
  return (
    <button type="button" className="ico" onClick={async () => {
      try { await navigator.clipboard.writeText(value); toast("Copied"); }
      catch { toast("Copying is blocked in this browser. Select the text and copy it.", true); }
    }}>{label}</button>
  );
}

/** A secret shown as dots until someone presses Show. */
export function Secret({ value }: { value: string }) {
  const [shown, setShown] = useState(false);
  if (!value) return <span className="muted">Not saved</span>;
  return (
    <>
      <span className="num">{shown ? value : "••••••••••"}</span>
      <button type="button" className="ico" onClick={() => setShown((s) => !s)}>{shown ? "Hide" : "Show"}</button>
      <CopyButton value={value} />
    </>
  );
}
