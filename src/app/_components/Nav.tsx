"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { clearSession, getSessionUser, type User } from "@/lib/api";
import { disconnectSocket, getSocket } from "@/lib/socket";
import { useEffect, useState } from "react";
import { useTheme } from "./ThemeContext";
import { RoleBadge } from "./Badge";
import { LogOut, Sun, Moon, Menu, X } from "lucide-react";

export function Nav() {
  const router = useRouter();
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [user, setUser] = useState<User | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isConnected, setIsConnected] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const u = getSessionUser();
    setUser(u);
    setMenuOpen(false);

    const socket = getSocket();
    if (socket) {
      setIsConnected(socket.connected);
      const onConnect = () => setIsConnected(true);
      const onDisconnect = () => setIsConnected(false);
      const onNotif = () => setUnreadCount((prev) => prev + 1);

      socket.on("connect", onConnect);
      socket.on("disconnect", onDisconnect);
      socket.on("notification:new", onNotif);

      return () => {
        socket.off("connect", onConnect);
        socket.off("disconnect", onDisconnect);
        socket.off("notification:new", onNotif);
      };
    }
  }, [pathname]);

  if (!user && pathname === "/login") return null;

  const navLinks = [
    { href: "/dashboard", label: "Overview", badge: undefined as number | undefined },
    { href: "/projects", label: "Projects", badge: undefined as number | undefined },
    {
      href: "/notifications",
      label: "Inbox",
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
    ...(user?.role === "admin"
      ? [{ href: "/users", label: "People", badge: undefined as number | undefined }]
      : []),
    { href: "/profile", label: "Profile", badge: undefined as number | undefined },
  ];

  const handleSignOut = () => {
    clearSession();
    disconnectSocket();
    setUser(null);
    router.push("/login");
  };

  const isActive = (href: string) =>
    pathname === href || (href !== "/dashboard" && pathname.startsWith(href));

  return (
    <header className="sticky top-0 z-40 w-full border-b border-line-strong bg-paper/95 backdrop-blur-[2px]">
      <div className="mx-auto flex h-14 max-w-7xl items-stretch justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-stretch gap-10">
          {/* Wordmark */}
          <Link
            href={user ? "/dashboard" : "/"}
            className="flex items-center gap-2 self-center"
            aria-label="CrewSync home"
          >
            <span className="grid h-6 w-6 place-items-center bg-ink font-mono text-[11px] font-semibold leading-none text-paper">
              C
            </span>
            <span className="font-serif text-[22px] leading-none tracking-tight">
              CrewSync<span className="text-accent">.</span>
            </span>
          </Link>

          {user && (
            <nav className="hidden items-stretch gap-1 md:flex" aria-label="Primary">
              {navLinks.map((link) => {
                const active = isActive(link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex items-center gap-1.5 px-3 text-[13px] transition-colors ${
                      active ? "text-ink" : "text-mute hover:text-ink"
                    }`}
                  >
                    {link.label}
                    {link.badge !== undefined && (
                      <span className="num min-w-4 bg-accent px-1 text-center text-[10px] leading-4 text-accent-fg">
                        {link.badge}
                      </span>
                    )}
                    {active && <span className="absolute inset-x-3 -bottom-px h-[3px] bg-accent" />}
                  </Link>
                );
              })}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {/* Socket status */}
          <div
            className="hidden items-center gap-2 sm:flex"
            title={isConnected ? "Real-time socket connected" : "Real-time socket reconnecting"}
          >
            <span className="relative flex h-2 w-2">
              {isConnected && (
                <span className="absolute inline-flex h-full w-full animate-ping bg-done opacity-60" />
              )}
              <span className={`relative inline-flex h-2 w-2 ${isConnected ? "bg-done" : "bg-todo"}`} />
            </span>
            <span className="eyebrow">{isConnected ? "Live" : "Offline"}</span>
          </div>

          <button
            onClick={toggleTheme}
            className="btn btn-ghost h-8 w-8 px-0"
            aria-label="Toggle theme"
            title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {user ? (
            <div className="flex items-center gap-3 border-l border-line pl-3">
              <div className="hidden text-right leading-tight lg:block">
                <p className="text-[13px] font-medium">{user.name}</p>
                <p className="font-mono text-[10px] text-mute">{user.email}</p>
              </div>
              <span className="hidden sm:inline-flex">
                <RoleBadge role={user.role} />
              </span>
              <button
                onClick={handleSignOut}
                className="btn btn-sm"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
              <button
                className="btn btn-ghost h-8 w-8 px-0 md:hidden"
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="Toggle menu"
                aria-expanded={menuOpen}
              >
                {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
            </div>
          ) : (
            <Link href="/login" className="btn btn-primary btn-sm">
              Sign in
            </Link>
          )}
        </div>
      </div>

      {/* Mobile menu */}
      {user && menuOpen && (
        <nav className="border-t border-line bg-paper md:hidden" aria-label="Mobile">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`flex items-center justify-between border-b border-line px-4 py-3 text-sm ${
                isActive(link.href) ? "text-accent" : "text-ink"
              }`}
            >
              {link.label}
              {link.badge !== undefined && (
                <span className="num bg-accent px-1.5 text-[10px] text-accent-fg">{link.badge}</span>
              )}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
