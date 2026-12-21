"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

type Toast = { text: string; bad?: boolean; key: number };
const Ctx = createContext<(text: string, bad?: boolean) => void>(() => {});
export const useToast = () => useContext(Ctx);

export function Toaster({ children }: { children: ReactNode }) {
  const [t, setT] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((text: string, bad = false) => {
    clearTimeout(timer.current);
    setT({ text, bad, key: Date.now() });
    timer.current = setTimeout(() => setT(null), bad ? 4200 : 2200);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      {t && <div key={t.key} className={`toast ${t.bad ? "toast--bad" : ""}`} role="status" aria-live="polite">{t.text}</div>}
    </Ctx.Provider>
  );
}
