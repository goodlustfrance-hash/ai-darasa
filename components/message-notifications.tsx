"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { useServerRole } from "@/lib/role";

const Counts = createContext(0);
export const refreshMessages = () => window.dispatchEvent(new Event("messages:refresh"));

export function MessageNotifications({ children }: { children: ReactNode }) {
  const role = useServerRole();
  const [count, setCount] = useState(0);
  const [notice, show] = useState(false);
  const href = role === "STUDENT" ? "/student/messages" : "/admin-pro/messages";
  useEffect(() => {
    if (role !== "STUDENT" && role !== "PRO_ADMIN") return;
    let previous = 0;
    let timer: ReturnType<typeof setTimeout>;
    let request: AbortController | undefined;
    async function check() {
      if (document.hidden) return;
      request?.abort();
      const current = request = new AbortController();
      try {
        const res = await fetch("/api/messages?count", {cache:"no-store", signal:current.signal});
        if (!res.ok) return;
        const value = Number((await res.json())[0].unread);
        if (current.signal.aborted) return;
        setCount(value);
        if (value > previous && !location.pathname.endsWith("/messages")) {
          show(true);
          clearTimeout(timer);
          timer = setTimeout(() => show(false), 6500);
        }
        previous = value;
      } catch { /* Réessayer au prochain passage. */ }
    }
    check();
    const interval = setInterval(check, 15000);
    window.addEventListener("messages:refresh", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      request?.abort();
      clearInterval(interval);
      clearTimeout(timer);
      window.removeEventListener("messages:refresh", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [role]);
  return <Counts.Provider value={count}>
    {children}
    <div role="status" className="fixed bottom-6 left-1/2 z-[80] -translate-x-1/2">
      {notice && count > 0 && <Link href={href} onClick={() => show(false)}
        className="flex items-center gap-3 whitespace-nowrap rounded-2xl bg-slate-950 px-5 py-4 text-sm font-semibold text-white shadow-xl">
        <Bell size={18} className="text-orange-400"/>{label(count)} →
      </Link>}
    </div>
  </Counts.Provider>;
}

const label = (n:number) => n === 1 ? "1 message non lu" : n + " messages non lus";
export function MessageBadge({ href }: { href: string }) {
  const count = useContext(Counts);
  return count && href.endsWith("/messages") ?
    <span aria-label={label(count)} className="relative ml-auto rounded-full bg-orange-400 px-2 text-xs font-bold leading-5 text-slate-950">{count}</span> : null;
}

export function MobileBell({ section }: { section: string }) {
  const count = useContext(Counts);
  if (section === "admin-super") return null;
  return <Link className="relative p-2" aria-label={"Messagerie, " + label(count)} href={`/${section}/messages`}>
    <Bell size={19}/>{count > 0 && <span className="absolute right-1 top-1 size-2.5 rounded-full bg-orange-500" />}
  </Link>;
}
