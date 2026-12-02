import React, { useState, useRef, useEffect, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Search, Settings, Sparkles, LogOut, User, ChevronDown, BookOpen, Plus, Menu } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { Tooltip } from "@/components/ui/tooltip";
import { useAuth } from "@/features/auth/AuthContext";
import { cn } from "@/lib/utils";

export interface DashboardHeaderProps {
  onOpenSearch: () => void;
  onOpenMobileNavigation: () => void;
  onNewChat: () => void;
  onNewNotebook: () => void;
  className?: string;
}

/**
 * Shared compact application navigation for every authenticated route.
 */
export function DashboardHeader({ onOpenSearch, onOpenMobileNavigation, onNewChat, onNewNotebook, className }: DashboardHeaderProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  const userInitials = useMemo(() => {
    if (user?.display_name) {
      return user.display_name
        .split(" ")
        .filter(Boolean)
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();
    }
    if (user?.email) {
      return user.email[0].toUpperCase();
    }
    return "U";
  }, [user]);

  const displayName =
    user?.display_name || (user?.email ? user.email.split("@")[0] : "Account");

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setProfileOpen(false);
      }
    };
    if (profileOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [profileOpen]);

  return (
    <header
      className={cn(
        "sticky top-0 z-20 w-full shrink-0 border-b border-border/70 glass-panel select-none transition-colors",
        className,
      )}
    >
      <div className="w-full h-14 px-3 sm:px-5 lg:px-7 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: AI Academic Assistant logo & branding */}
        <Link
          to="/"
          className="flex items-center gap-2 sm:gap-2.5 font-extrabold tracking-tight text-foreground hover:opacity-90 transition-opacity min-w-0"
          aria-label="AI Academic Assistant Home"
        >
          <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-center text-primary shadow-xs shrink-0">
            <Sparkles size={14} className="text-primary sm:size-[15px]" aria-hidden="true" />
          </div>
          <span className="text-[13px] sm:text-base font-extrabold tracking-tight text-foreground whitespace-nowrap">
            AI Academic <span className="text-primary font-black">Assistant</span>
          </span>
        </Link>

        <div className="lg:hidden shrink-0">
          <Tooltip content="Open navigation menu" placement="bottom">
            <IconButton
              aria-label="Open navigation menu"
              aria-haspopup="dialog"
              variant="ghost"
              size="sm"
              onClick={onOpenMobileNavigation}
            >
              <Menu size={18} aria-hidden="true" />
            </IconButton>
          </Tooltip>
        </div>

        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1 shrink-0">
          <Link to="/notebooks" className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <BookOpen size={15} aria-hidden="true" /> Notebooks
          </Link>
          <Button type="button" variant="outline" size="sm" onClick={onNewNotebook} className="h-8 gap-1.5 rounded-lg">
            <Plus size={14} aria-hidden="true" /> New Notebook
          </Button>
          {location.pathname !== "/" && (
            <Button type="button" variant="lime" size="sm" onClick={onNewChat} className="h-8 gap-1.5 rounded-lg">
              <Sparkles size={14} aria-hidden="true" /> New Chat
            </Button>
          )}
        </nav>

        {/* Right: Search, Theme Toggle, Settings, and User Profile */}
        <div className="hidden lg:flex items-center gap-0.5 sm:gap-2.5 shrink-0">
          <Tooltip content="Search (Ctrl+K)">
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search"
              className="hidden sm:inline-flex items-center gap-2 h-8 px-3 rounded-lg border border-border/80 bg-muted/40 hover:bg-muted/70 text-muted-foreground hover:text-foreground text-xs font-medium transition-colors cursor-pointer"
            >
              <Search size={13} aria-hidden="true" />
              <span>Search</span>
              <kbd className="hidden md:inline-block text-[10px] font-mono px-1.5 py-0.2 rounded bg-card border border-border/60">
                ⌘K
              </kbd>
            </button>
          </Tooltip>

          <ThemeToggle />

          <Tooltip content="Settings">
            <button
              type="button"
              onClick={() => navigate("/settings")}
              aria-label="Settings"
              className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-transparent hover:border-border/60 hover:bg-muted/60 text-muted-foreground hover:text-foreground text-xs font-medium transition-colors cursor-pointer"
            >
              <Settings size={15} aria-hidden="true" />
              <span className="hidden md:inline">Settings</span>
            </button>
          </Tooltip>

          {/* Profile Avatar & Popover Menu */}
          <div ref={profileRef} className="relative pl-1 border-l border-border/50">
            <button
              type="button"
              onClick={() => setProfileOpen((prev) => !prev)}
              aria-label="User profile menu"
              aria-haspopup="menu"
              aria-expanded={profileOpen}
              className="inline-flex items-center gap-2 h-8 pl-1 pr-1.5 rounded-full hover:bg-muted/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="h-7 w-7 rounded-full bg-primary/15 text-primary border border-primary/30 flex items-center justify-center text-xs font-bold shrink-0">
                {userInitials}
              </span>
              <span className="hidden lg:inline text-xs font-semibold text-foreground max-w-[120px] truncate">
                {displayName}
              </span>
              <ChevronDown
                size={13}
                className={cn(
                  "hidden sm:block text-muted-foreground transition-transform duration-150",
                  profileOpen && "rotate-180",
                )}
                aria-hidden="true"
              />
            </button>

            {profileOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-2 w-60 rounded-xl border border-border/80 glass-panel p-2 shadow-xl z-50"
              >
                <div className="px-2.5 py-2 border-b border-border/60 mb-1.5">
                  <p className="text-xs font-bold text-foreground truncate">{displayName}</p>
                  {user?.email && (
                    <p className="text-[11px] font-mono text-muted-foreground truncate mt-0.5">
                      {user.email}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setProfileOpen(false);
                    navigate("/settings");
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors cursor-pointer text-left"
                >
                  <User size={14} className="text-muted-foreground shrink-0" />
                  <span>Profile &amp; Settings</span>
                </button>

                <div className="my-1 h-px bg-border/60" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setProfileOpen(false);
                    logout();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-destructive hover:bg-destructive/10 transition-colors cursor-pointer text-left"
                >
                  <LogOut size={14} className="shrink-0" />
                  <span>Log out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
