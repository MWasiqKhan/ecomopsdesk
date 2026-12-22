"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { APP_NAME, ROLE_LABEL, type Role } from "@/lib/config";
import { logout } from "@/app/actions/auth";
import { initials } from "./ui";

export function TopBar({ user, showTeam, showActivity }: { user: { name: string; email: string; role: Role }; showTeam: boolean; showActivity: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const off = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("click", off);
    return () => document.removeEventListener("click", off);
  }, []);
  useEffect(() => setOpen(false), [path]);
  const links = [{ href: "/", label: "Dashboard", on: path === "/" || path.startsWith("/b/") || path.startsWith("/c/") }];
  if (showTeam) links.push({ href: "/team", label: showActivity ? "Team & access" : "Invite", on: path.startsWith("/team") });
  if (showActivity) links.push({ href: "/activity", label: "Activity", on: path.startsWith("/activity") });
  return (
    <header className="top">
      <div className="top__in">
        <Link href="/" className="mark" aria-label={`${APP_NAME} home`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="mark__full" src="/brand/opsledger-logo.png" alt={APP_NAME} width={125} height={30} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="mark__icon" src="/brand/opsledger-mark.png" alt={APP_NAME} width={30} height={30} />
        </Link>
        <nav className="nav" aria-label="Main">
          {links.map((l) => <Link key={l.href} href={l.href} className={l.on ? "on" : ""}>{l.label}</Link>)}
        </nav>
        <div className="me" ref={box}>
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu">
            <span className="avatar">{initials(user.name)}</span>
            <span className="me__t"><b>{user.name}</b><span>{ROLE_LABEL[user.role]}</span></span>
          </button>
          {open && (
            <div className="menu" role="menu">
              <div style={{ padding: "6px 10px 8px" }}><b style={{ display: "block", fontSize: 13.5 }}>{user.name}</b><span className="muted small">{user.email}</span></div>
              <hr />
              <Link href="/account" role="menuitem">My account</Link>
              <form action={logout}><button type="submit" role="menuitem">Sign out</button></form>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
