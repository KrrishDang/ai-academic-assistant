import React, { lazy, Suspense, useState, useEffect, useRef, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { WorkspaceHeader } from "./WorkspaceHeader";
import { DashboardHeader } from "./DashboardHeader";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { GlobalSearch } from "@/features/search/GlobalSearch";
import { useAuth } from "@/features/auth/AuthContext";
import { createNotebook } from "@/lib/api";
import { createChatWorkspace, ChatCreationError } from "@/features/chat/chatService";
import { useToast } from "@/components/ui/toast";
import { NavigationLayoutProvider } from "@/features/preferences/NavigationLayoutProvider";
import { useNavigationLayout } from "@/features/preferences/useNavigationLayout";
import { cn } from "@/lib/utils";

const NavigationSidebar = lazy(() =>
  import("./NavigationSidebar").then((module) => ({ default: module.NavigationSidebar })),
);

export interface AppShellProps {
  children?: ReactNode;
}

/**
 * Master Application Shell (The Academic Monolith).
 * Provides a consistent top navigation, global keyboard shortcuts, and search palette.
 */
export function AppShell({ children }: AppShellProps) {
  return (
    <NavigationLayoutProvider>
      <AppShellContent>{children}</AppShellContent>
    </NavigationLayoutProvider>
  );
}

function AppShellContent({ children }: AppShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { navigationLayout } = useNavigationLayout();

  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    typeof window !== "undefined" && window.innerWidth < 1024,
  );
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1280,
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);
  const toast = useToast();

  useEffect(() => {
    const updateViewport = () => {
      setViewportWidth(window.innerWidth);
      setSidebarCollapsed(window.innerWidth < 1024);
      if (window.innerWidth >= 1024) setMobileDrawerOpen(false);
    };
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const panel = mobileDrawerRef.current;
    if (!panel) return;
    if (mobileDrawerOpen) panel.removeAttribute("inert");
    else panel.setAttribute("inert", "");
  }, [mobileDrawerOpen, viewportWidth]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const drawer = mobileDrawerRef.current;
    const focusable = () => drawer?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    focusable()?.[0]?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileDrawerOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items?.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
  }, [mobileDrawerOpen]);

  // New Notebook Quick Modal State
  const [newNotebookOpen, setNewNotebookOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Global Search shortcut (Ctrl+K / Cmd+K).
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchModalOpen((prev) => !prev);
      }
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "b" &&
        navigationLayout === "sidebar" &&
        viewportWidth >= 768
      ) {
        e.preventDefault();
        setSidebarCollapsed((collapsed) => !collapsed);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [navigationLayout, viewportWidth]);

  const handleCreateNotebook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      setCreateError("Title is required.");
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const created = await createNotebook({
        title: newTitle.trim(),
        description: newDesc.trim() || undefined,
      });
      setNewNotebookOpen(false);
      setNewTitle("");
      setNewDesc("");
      navigate(`/notebooks/${created.id}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to create notebook.";
      setCreateError(msg || "Failed to create notebook.");
    } finally {
      setCreating(false);
    }
  };

  const { isAuthenticated } = useAuth();
  const isPublicLanding =
    (location.pathname === "/" && !isAuthenticated) ||
    location.pathname === "/landing" ||
    location.pathname === "/welcome";

  if (isPublicLanding) {
    return <div className="min-h-screen bg-[#0B0B0C] text-[#FAFAFA]">{children}</div>;
  }

  const isEdgeToEdgeWorkspace =
    location.pathname.startsWith("/notebooks/") && location.pathname !== "/notebooks";
  const isAuthenticatedArea = isAuthenticated;
  const isMobile = viewportWidth < 768;
  const usesNavigationDrawer = viewportWidth < 1024;
  const showSidebar = isAuthenticatedArea && navigationLayout === "sidebar" && !isMobile;

  // The dashboard's isDashboardStandalone route and every authenticated route share DashboardHeader.

  return (
    <div
      className={cn(
        "bg-background text-foreground flex overflow-x-hidden selection:bg-[#C6F432]/30 selection:text-[#0B0B0C] dark:selection:text-[#C6F432] relative",
        isEdgeToEdgeWorkspace ? "h-screen max-h-screen overflow-hidden" : "min-h-screen",
        showSidebar ? "flex-row" : "flex-col",
      )}
    >
      {/* ─── Ambient Lighting & Visual Depth Layer ─────────────────── */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-32 left-1/3 w-[600px] h-[350px] bg-primary/[0.05] dark:bg-primary/[0.035] blur-[130px] rounded-full" />
        <div className="absolute bottom-10 right-10 w-[450px] h-[350px] bg-primary/[0.04] dark:bg-primary/[0.025] blur-[120px] rounded-full" />
      </div>

      {isAuthenticatedArea && !isMobile && (
        <div
          aria-hidden={!showSidebar}
          className="sticky top-0 z-30 h-screen shrink-0 overflow-hidden transition-[width,opacity] duration-200 ease-in-out motion-reduce:transition-none"
          style={{
            width: showSidebar ? (sidebarCollapsed ? 68 : 240) : 0,
            opacity: showSidebar ? 1 : 0,
          }}
        >
          {showSidebar && (
            <Suspense fallback={null}>
              <NavigationSidebar
                isCollapsed={sidebarCollapsed}
                onToggleCollapse={() => setSidebarCollapsed((collapsed) => !collapsed)}
                onOpenSearch={() => setSearchModalOpen(true)}
                onOpenNewNotebook={() => setNewNotebookOpen(true)}
              />
            </Suspense>
          )}
        </div>
      )}

      {/* ─── Main Application Stage ──────────────────────────────────── */}
      <div
        className={cn(
          "flex-1 flex flex-col min-w-0",
          isEdgeToEdgeWorkspace && "min-h-0 h-full overflow-hidden",
        )}
      >
        {/* Top Bar is the default desktop layout; phones always use the menu drawer. */}
        {isAuthenticatedArea && (navigationLayout === "top-bar" || isMobile) ? (
          <DashboardHeader
            onOpenSearch={() => setSearchModalOpen(true)}
            onOpenMobileNavigation={() => setMobileDrawerOpen(true)}
            onNewChat={async () => {
              try {
                const { notebook, conversation } = await createChatWorkspace();
                toast.success("Chat created", `Notebook "${notebook.title}" is ready.`);
                navigate(`/notebooks/${notebook.id}?conversation=${conversation.id}`);
              } catch (error) {
                if (error instanceof ChatCreationError) {
                  navigate(`/notebooks/${error.notebookId}`);
                }
                toast.error("Could not start chat", error instanceof Error ? error.message : "Please try again.");
              }
            }}
            onNewNotebook={() => setNewNotebookOpen(true)}
          />
        ) : !isAuthenticatedArea ? (
          <WorkspaceHeader onOpenMobileDrawer={() => {}} onOpenSearch={() => setSearchModalOpen(true)} />
        ) : null}

        {/* Dynamic Route Content */}
        <main
          className={cn(
            "flex-1 min-h-0",
            isEdgeToEdgeWorkspace
              ? "p-0 overflow-hidden flex flex-col"
              : "p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full",
          )}
        >
          {children}
        </main>
      </div>

      {isAuthenticatedArea && usesNavigationDrawer && (
          <div
            aria-hidden={!mobileDrawerOpen}
            className={cn(
              "fixed inset-0 z-50 flex lg:hidden transition-opacity duration-200 motion-reduce:transition-none",
              mobileDrawerOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
            )}
          >
            <button
              type="button"
              aria-label="Close navigation menu"
              tabIndex={mobileDrawerOpen ? 0 : -1}
              className="absolute inset-0 bg-background/75 backdrop-blur-sm"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <div
              ref={mobileDrawerRef}
              role="dialog"
              aria-modal={mobileDrawerOpen}
              aria-label="Navigation menu"
              className={cn(
                "relative z-10 h-full w-[280px] max-w-[85vw] shadow-2xl transition-transform duration-200 ease-in-out motion-reduce:transition-none",
                mobileDrawerOpen ? "translate-x-0" : "-translate-x-full",
              )}
            >
              <Suspense fallback={null}>
                <NavigationSidebar
                  isCollapsed={false}
                  isMobile
                  isOpen={mobileDrawerOpen}
                  onCloseMobile={() => setMobileDrawerOpen(false)}
                  onToggleCollapse={() => {}}
                  onOpenSearch={() => {
                    setMobileDrawerOpen(false);
                    setSearchModalOpen(true);
                  }}
                  onOpenNewNotebook={() => {
                    setMobileDrawerOpen(false);
                    setNewNotebookOpen(true);
                  }}
                />
              </Suspense>
            </div>
          </div>
      )}

      {/* ─── Global Search Modal (Ctrl+K / Cmd+K) ────────────────────── */}
      <Dialog
        open={searchModalOpen}
        onOpenChange={setSearchModalOpen}
        title="Global Search & Jump"
        description="Search course notes, documents, and previous study conversations."
        className="max-w-xl p-4 sm:p-6"
      >
        <div className="pt-2">
          <GlobalSearch />
        </div>
      </Dialog>

      {/* ─── Quick Create Course Modal ───────────────────────────────── */}
      <Dialog
        open={newNotebookOpen}
        onOpenChange={setNewNotebookOpen}
        title="Create Course Notebook"
        description="Create a dedicated academic workspace for lecture notes and study materials."
      >
        <form onSubmit={handleCreateNotebook} className="space-y-4 pt-2">
          <Input
            label="Course Title"
            placeholder="e.g. Thermodynamics & Fluid Mechanics"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            error={createError || undefined}
            autoFocus
          />

          <Textarea
            label="Course Description (Optional)"
            placeholder="Semester notes, reference textbook chapters, and exam scope."
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            rows={3}
          />

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setNewNotebookOpen(false)}
              disabled={creating}
            >
              Cancel
            </Button>
            <Button type="submit" variant="lime" isLoading={creating}>
              Create Course
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
