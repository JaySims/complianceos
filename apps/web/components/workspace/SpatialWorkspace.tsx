"use client";

import React, { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  LayoutDashboard,
  Building2,
  ShieldCheck,
  FileText,
  Wallet,
  Briefcase,
  LogOut,
  Menu,
  X,
} from "lucide-react";

import SignatureMark from "@/components/brand/SignatureMark";
import type { WorkspaceIdentity } from "@/lib/workspace/workspaceIdentity";

// Only established routes are included. Each destination retains its own
// server-side authorization and existing read/write permission checks.
const navigation = [
  { href: "/dashboard", label: "Executive overview", compactLabel: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/documents", label: "Document vault", compactLabel: "Vault", icon: FileText },
  { href: "/workspace/compliance", label: "Compliance & evidence", compactLabel: "Compliance", icon: ShieldCheck },
  { href: "/workspace/governance", label: "Governance", compactLabel: "Governance", icon: Building2 },
  { href: "/workspace/funding", label: "Funding readiness", compactLabel: "Funding", icon: Wallet },
  { href: "/workspace/procurement", label: "Procurement readiness", compactLabel: "Procurement", icon: Briefcase },
] as const;

const collapseKey = "complianceos.workspace.rail-collapsed";
const collapseEvent = "complianceos:workspace-rail";
let railPreference = true;

function readRailPreference() {
  try {
    const stored = window.localStorage.getItem(collapseKey);
    if (stored !== null) return stored === "true";
  } catch {
    // Storage restrictions should not prevent local navigation.
  }
  return railPreference;
}

function subscribeRailPreference(listener: () => void) {
  window.addEventListener(collapseEvent, listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === collapseKey || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(collapseEvent, listener);
    window.removeEventListener("storage", onStorage);
  };
}

function setRailPreference(collapsed: boolean) {
  railPreference = collapsed;
  try {
    window.localStorage.setItem(collapseKey, String(collapsed));
  } catch {
    // Keep the preference in memory for the current browser document.
  }
  window.dispatchEvent(new Event(collapseEvent));
}

export function workspaceRouteLabel(pathname: string): string {
  return navigation.find((item) => item.href === pathname)?.label ??
    "Workspace";
}

export async function requestWorkspaceSignOut() {
  const response = await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
  });
  const result = await response.json();
  if (!response.ok || result.success !== true) {
    throw new Error("Sign out failed");
  }
}

export default function SpatialWorkspace({
  identity,
  children,
}: {
  identity: WorkspaceIdentity;
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const collapsed = useSyncExternalStore(
    subscribeRailPreference,
    readRailPreference,
    () => true
  );
  const [mobileMenuPath, setMobileMenuPath] = useState<string | null>(null);
  const mobileOpen = mobileMenuPath === pathname;
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const logoutPending = useRef(false);
  const mobileToggle = useRef<HTMLButtonElement>(null);

  async function signOut() {
    if (logoutPending.current) return;
    logoutPending.current = true;
    setSigningOut(true);
    setLogoutError(false);

    try {
      await requestWorkspaceSignOut();
      // A full navigation discards authenticated client and router state.
      window.location.replace("/login");
    } catch {
      logoutPending.current = false;
      setSigningOut(false);
      setLogoutError(true);
    }
  }

  const viewerName = identity.viewerName.trim() || "Signed-in user";
  const organizationName = identity.organizationName.trim() || "Organisation";
  const membershipRole = identity.membershipRole.toLowerCase();
  const roleLabel = membershipRole.charAt(0).toUpperCase() + membershipRole.slice(1);

  return (
    <div
      className="cos cos-spatial-workspace"
      data-collapsed={collapsed}
      data-mobile-open={mobileOpen}
      onKeyDown={(event) => {
        if (event.key === "Escape" && mobileOpen) {
          setMobileMenuPath(null);
          mobileToggle.current?.focus();
        }
      }}
    >
      <a href="#workspace-content" className="spatial-skip-link">
        Skip to workspace content
      </a>

      <header className="spatial-topbar">
        <div className="spatial-topbar-context">
          <button
            type="button"
            ref={mobileToggle}
            className="spatial-mobile-toggle"
            aria-expanded={mobileOpen}
            aria-controls="spatial-navigation"
            aria-label={mobileOpen ? "Close workspace navigation" : "Open workspace navigation"}
            onClick={() => setMobileMenuPath(mobileOpen ? null : pathname)}
          >
            {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
          <div className="spatial-mobile-mark"><SignatureMark /></div>
          <div className="spatial-route-context">
            <span className="spatial-organization" title={organizationName}>{organizationName}</span>
            <span className="spatial-route-label">{workspaceRouteLabel(pathname)}</span>
          </div>
        </div>

        <div className="spatial-account">
          <div className="spatial-avatar" aria-hidden="true">
            {Array.from(viewerName)[0]?.toUpperCase()}
          </div>
          <div className="spatial-account-text">
            <span title={viewerName}>{viewerName}</span>
            <small>{roleLabel}</small>
          </div>
          <button
            type="button"
            className="spatial-signout"
            aria-label={signingOut ? "Signing out" : "Sign out"}
            aria-busy={signingOut}
            title="Sign out"
            disabled={signingOut}
            onClick={() => void signOut()}
          >
            <LogOut size={19} aria-hidden="true" />
            <span>{signingOut ? "Signing out…" : "Sign out"}</span>
          </button>
        </div>
      </header>

      <aside className="spatial-rail">
        <Link href="/dashboard" prefetch={false} className="spatial-brand" aria-label="ComplianceOS executive overview">
          <SignatureMark />
          <span className="spatial-wordmark">ComplianceOS</span>
        </Link>
        <div className="spatial-mobile-account">
          <strong>{viewerName}</strong>
          <small>{roleLabel}</small>
        </div>
        <nav id="spatial-navigation" aria-label="Workspace navigation">
          <div className="spatial-nav-heading">Workspace</div>
          {navigation.map(({ href, label, compactLabel, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              prefetch={false}
              aria-label={label}
              title={label}
              aria-current={pathname === href ? "page" : undefined}
              className="spatial-nav-link"
              onClick={() => setMobileMenuPath(null)}
            >
              <Icon aria-hidden="true" size={21} strokeWidth={1.7} />
              <span className="spatial-nav-label">{label}</span>
              <span className="spatial-nav-caption" aria-hidden="true">{compactLabel}</span>
            </Link>
          ))}
        </nav>

        <button
          type="button"
          className="spatial-collapse"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-controls="spatial-navigation"
          aria-expanded={!collapsed}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={() => setRailPreference(!collapsed)}
        >
          <ArrowLeft size={19} aria-hidden="true" />
          <span className="spatial-nav-label">Collapse sidebar</span>
          <span className="spatial-nav-caption" aria-hidden="true">Expand</span>
        </button>
      </aside>

      <div className="spatial-stage">
        {logoutError && (
          <p className="spatial-logout-error" role="alert">
            Unable to sign out. Please try again.
          </p>
        )}

        <div className="spatial-content" id="workspace-content" tabIndex={-1}>
          {children}
        </div>
      </div>
    </div>
  );
}
