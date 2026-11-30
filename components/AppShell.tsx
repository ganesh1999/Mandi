"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  CalendarDays,
  LogOut,
  Mic,
  Warehouse,
} from "lucide-react";
import { useI18n } from "@/components/LanguageProvider";
import { clearLanguage, clearUsername } from "@/lib/session";

export function AppShell({
  children,
  username,
}: {
  children: React.ReactNode;
  username?: string | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useI18n();

  const links = [
    { href: "/home", label: t("navSpeak"), Icon: Mic },
    { href: "/dashboard", label: t("navToday"), Icon: CalendarDays },
    { href: "/inventory", label: t("navStock"), Icon: Warehouse },
    { href: "/ledger", label: t("navLedger"), Icon: BookOpen },
  ];

  function switchProfile() {
    clearUsername();
    clearLanguage();
    router.replace("/");
  }

  return (
    <div className="mandi-phone">
      <header className="z-20 shrink-0 border-b border-[var(--mandi-border)] bg-[var(--mandi-surface)]/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-[family-name:var(--font-display)] text-xl tracking-tight text-[var(--mandi-green)]">
              MANDI
            </p>
            <p className="max-w-[12rem] truncate text-[10px] leading-tight text-[var(--mandi-muted)]">
              {t("tagline")}
            </p>
            {username ? (
              <p className="mt-0.5 truncate text-xs font-medium text-[var(--mandi-muted)]">
                @{username}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={switchProfile}
            className="btn-secondary inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs"
            aria-label={t("switch")}
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={2.25} />
            {t("switch")}
          </button>
        </div>
      </header>

      <main className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        <div className="flex min-h-full flex-col">{children}</div>
      </main>

      <nav
        className="z-20 shrink-0 border-t border-[var(--mandi-border)] bg-[var(--mandi-surface)] px-2 pt-2"
        style={{
          height: "calc(var(--mandi-nav-h) + env(safe-area-inset-bottom, 0px))",
          paddingBottom: "max(0.4rem, env(safe-area-inset-bottom, 0px))",
        }}
      >
        <ul className="grid h-14 grid-cols-4 gap-1">
          {links.map((l) => {
            const active = pathname === l.href;
            const Icon = l.Icon;
            return (
              <li key={l.href} className="h-full">
                <Link
                  href={l.href}
                  className={`flex h-full flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition duration-200 ${
                    active
                      ? "bg-[var(--mandi-green)] text-white"
                      : "text-[var(--mandi-muted)] hover:bg-[var(--mandi-chip)]"
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 transition-transform duration-200 ${
                      active ? "scale-110 text-white" : ""
                    }`}
                    strokeWidth={active ? 2.5 : 2}
                  />
                  <span className={active ? "text-white" : undefined}>
                    {l.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
