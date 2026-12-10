"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { supabase } from "../../lib/supabase/client";

type NavItem = { label: string; href: string };

const dashboardItem: NavItem = { label: "Dashboard", href: "/dashboard" };
const myRequestsItem: NavItem = {
  label: "My Requests",
  href: "/dashboard/requisitions",
};
const createRequestItem: NavItem = {
  label: "Create Request",
  href: "/dashboard/requisitions/new",
};
const approvalsItem: NavItem = {
  label: "Approvals",
  href: "/dashboard/approvals",
};
const historyItem: NavItem = {
  label: "History",
  href: "/dashboard/history",
};
const reportsItem: NavItem = {
  label: "Reports",
  href: "/dashboard/reports",
};
const budgetItem: NavItem = {
  label: "Spending",
  href: "/dashboard/spending",
};
const userManagementItem: NavItem = {
  label: "User Management",
  href: "/dashboard/users",
};
const assistantItem: NavItem = {
  label: "Ask DocuPulse",
  href: "/dashboard/assistant",
};
const aboutItem: NavItem = {
  label: "About DocuPulse",
  href: "/about",
};
const accountItem: NavItem = {
  label: "My Account",
  href: "/dashboard/account",
};
const notificationsItem: NavItem = {
  label: "Notifications",
  href: "/dashboard/notifications",
};

// Every role can create and follow its own requests
const baseItems: NavItem[] = [dashboardItem, myRequestsItem, createRequestItem];

// Extra menu items for each role (a person gets the items of all their roles)
// ITRO only manages accounts. Logistics is the main office, so it gets Reports.
const extrasByRole: Record<string, NavItem[]> = {
  "Department Head": [approvalsItem, historyItem],
  "Academic Services": [approvalsItem, historyItem],
  "Executive Director": [approvalsItem, historyItem, budgetItem],
  Finance: [approvalsItem, historyItem, budgetItem],
  Logistics: [approvalsItem, historyItem, reportsItem],
  ITRO: [userManagementItem],
};

function buildMenu(roles: string[]): NavItem[] {
  if (roles.length === 0) return [dashboardItem];

  const items: NavItem[] = [...baseItems];
  roles.forEach((role) => {
    (extrasByRole[role] ?? []).forEach((item) => {
      if (!items.some((existing) => existing.href === item.href)) {
        items.push(item);
      }
    });
  });
  items.push(notificationsItem);
  items.push(assistantItem);
  items.push(accountItem);
  items.push(aboutItem);
  return items;
}

type UserInfo = {
  name: string;
  roles: string[];
};

// The sidebar menu. It is the only part that reads the current URL,
// so it sits inside its own Suspense boundary (see DashboardLayout below).
function SidebarNav({
  roles,
  onNavigate,
}: Readonly<{ roles: string[]; onNavigate: () => void }>) {
  const pathname = usePathname();
  const navItems: NavItem[] = buildMenu(roles);

  // Highlight only the best matching item (the longest matching link)
  const activeHref = navItems
    .filter(
      (item) =>
        pathname === item.href || pathname.startsWith(item.href + "/")
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <nav className="flex-1 overflow-y-auto p-4">
      <ul className="space-y-1">
        {navItems.map((item) => {
          const isActive = item.href === activeHref;

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={onNavigate}
                className={`block rounded-xl px-4 py-3 text-sm font-medium transition ${
                  isActive
                    ? "bg-[#FFC72C] text-[#003B7A]"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const router = useRouter();
  const [info, setInfo] = useState<UserInfo | null>(null);
  const [checking, setChecking] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    async function checkUser() {
      // 1. Is someone signed in?
      const { data } = await supabase.auth.getUser();

      if (!data.user) {
        // Remember where the person was headed (for example from a QR code)
        const here = window.location.pathname + window.location.search;
        router.replace(`/login?next=${encodeURIComponent(here)}`);
        return;
      }

      // 2. Get their name and all their roles
      const [userResult, roleResult] = await Promise.all([
        supabase
          .from("users")
          .select("first_name, last_name")
          .eq("id", data.user.id)
          .single(),
        supabase
          .from("user_roles")
          .select("role_name")
          .eq("user_id", data.user.id),
      ]);

      const roles = (roleResult.data ?? []).map((r) => r.role_name);

      if (!userResult.data || roles.length === 0) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      setInfo({
        name: `${userResult.data.first_name} ${userResult.data.last_name}`.trim(),
        roles,
      });
      setChecking(false);
    }

    void checkUser();
  }, [router]);

  async function handleSignOut() {
    setMenuOpen(false);
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return (
    <div className="flex min-h-screen bg-[#F1F5F9]">
      {/* Dark backdrop behind the menu on phones */}
      {menuOpen && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 z-30 bg-black/50 md:hidden print:hidden"
        />
      )}

      {/* Sidebar: a slide-in menu on phones, a fixed column on larger screens */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col bg-[#050B1F] text-white transition-transform duration-200 md:static md:translate-x-0 ${
          menuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="border-b border-white/10 p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Image
                src="/apc-logo.png"
                alt="Asia Pacific College seal"
                width={44}
                height={44}
                priority
                className="h-11 w-11 shrink-0 object-contain"
              />
              <h1 className="text-2xl font-bold tracking-tight">DocuPulse</h1>
            </div>
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setMenuOpen(false)}
              className="rounded-md p-1 text-slate-300 hover:bg-white/10 hover:text-white md:hidden"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <div className="mt-4 h-0.5 w-10 rounded-full bg-[#FFC72C]" />
          <p className="mt-3 text-xs text-slate-400">Asia Pacific College</p>
        </div>

        <Suspense fallback={<nav className="flex-1 p-4" />}>
          <SidebarNav
            roles={info?.roles ?? []}
            onNavigate={() => setMenuOpen(false)}
          />
        </Suspense>

        <p className="p-4 text-xs text-slate-500">
          © 2026 Asia Pacific College
        </p>
      </aside>

      {/* Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 md:px-6 md:py-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMenuOpen(true)}
              className="rounded-md border border-slate-300 p-2 text-slate-700 hover:bg-slate-50 md:hidden"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <span className="text-base font-bold text-[#003B7A] sm:hidden">
              DocuPulse
            </span>
            <p className="hidden text-xs font-semibold uppercase tracking-widest text-slate-400 sm:block">
              Document Tracking
            </p>
          </div>

          <div className="flex min-w-0 items-center gap-3 md:gap-4">
            <div className="hidden min-w-0 text-right sm:block">
              <p className="truncate text-sm font-semibold text-slate-800">
                {info?.name}
              </p>
              <p className="truncate text-xs text-slate-500">
                {info?.roles.join(", ")}
              </p>
            </div>
            <button
              onClick={handleSignOut}
              className="shrink-0 rounded-xl bg-[#003B7A] px-4 py-2 text-sm font-semibold text-white transition hover:brightness-125"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className={`min-w-0 flex-1 ${checking ? "invisible" : ""}`}>
          {children}
        </main>
      </div>
    </div>
  );
}
