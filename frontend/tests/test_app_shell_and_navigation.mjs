import test from "node:test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import {
  NAVIGATION_LAYOUT_STORAGE_KEY,
  normalizeNavigationLayout,
  readNavigationLayout,
  writeNavigationLayout,
} from "../src/features/preferences/navigationLayoutPreference.ts";

test("AppShell Navigation: Route-Aware Matching Logic", async (t) => {
  const isRouteActive = (routePath, targetItem) => {
    if (targetItem.id === "workspace") {
      return routePath === "/";
    }
    return routePath.startsWith(targetItem.to);
  };

  await t.test("New Chat and Notebooks are active on their own routes", () => {
    const workspaceDef = { id: "workspace", to: "/notebooks" };
    assert.equal(isRouteActive("/", workspaceDef), true);
    assert.equal(isRouteActive("/notebooks", workspaceDef), false);
    assert.equal(isRouteActive("/notebooks/nb-123", workspaceDef), false);
    const notebooksDef = { id: "notebooks", to: "/notebooks" };
    assert.equal(isRouteActive("/notebooks", notebooksDef), true);
    assert.equal(isRouteActive("/notebooks/nb-123", notebooksDef), true);
    assert.equal(isRouteActive("/settings", workspaceDef), false);
  });

  await t.test("Settings is active on '/settings'", () => {
    const settingsDef = { id: "settings", to: "/settings" };
    assert.equal(isRouteActive("/settings", settingsDef), true);
    assert.equal(isRouteActive("/notebooks", settingsDef), false);
  });

  await t.test("Secondary routes (Documents, Tools) match their respective paths", () => {
    const docsDef = { id: "documents", to: "/documents" };
    const toolsDef = { id: "tools", to: "/tools" };
    assert.equal(isRouteActive("/documents", docsDef), true);
    assert.equal(isRouteActive("/tools", toolsDef), true);
    assert.equal(isRouteActive("/documents", toolsDef), false);
  });
});

test("AppShell Navigation: Breadcrumb Computation Contract", async (t) => {
  function getBreadcrumb(path) {
    if (path === "/" || path === "/notebooks") {
      return { title: "Course Notebooks", breadcrumbs: ["Academic Workspace", "Courses"] };
    }
    if (path.startsWith("/notebooks/")) {
      return { title: "Course Workspace", breadcrumbs: ["Workspace", "Active Course"] };
    }
    if (path === "/documents" || path === "/upload") {
      return { title: "Source Documents", breadcrumbs: ["Library", "Documents"] };
    }
    if (path === "/tools") {
      return { title: "AI Study Tools", breadcrumbs: ["Library", "AI Studio"] };
    }
    if (path === "/settings") {
      return { title: "Account & Settings", breadcrumbs: ["System", "Preferences"] };
    }
    return { title: "AI Academic Assistant", breadcrumbs: ["Workspace"] };
  }

  await t.test("Generates correct title and breadcrumbs for all primary views", () => {
    assert.deepEqual(getBreadcrumb("/notebooks").breadcrumbs, ["Academic Workspace", "Courses"]);
    assert.equal(getBreadcrumb("/notebooks/123").title, "Course Workspace");
    assert.deepEqual(getBreadcrumb("/settings").breadcrumbs, ["System", "Preferences"]);
    assert.deepEqual(getBreadcrumb("/documents").breadcrumbs, ["Library", "Documents"]);
    assert.equal(getBreadcrumb("/unknown").title, "AI Academic Assistant");
  });
});

test("AppShell Navigation: User Profile & Initials Generation", async (t) => {
  function getUserInitials(user) {
    if (user?.display_name) {
      return user.display_name
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();
    }
    if (user?.email) {
      return user.email[0].toUpperCase();
    }
    return "G";
  }

  await t.test("Extracts up to 2 uppercase initials from display_name", () => {
    assert.equal(getUserInitials({ display_name: "Alan Turing" }), "AT");
    assert.equal(getUserInitials({ display_name: "Marie Sklodowska Curie" }), "MS");
    assert.equal(getUserInitials({ display_name: "Einstein" }), "E");
  });

  await t.test("Falls back to email first character when display_name is absent", () => {
    assert.equal(getUserInitials({ email: "student@harvard.edu" }), "S");
  });

  await t.test("Returns 'G' for unauthenticated guests", () => {
    assert.equal(getUserInitials(null), "G");
    assert.equal(getUserInitials(undefined), "G");
  });
});

test("AppShell Responsive Layout: Desktop sidebar and compact drawer contracts", async (t) => {
  const shell = await readFile(new URL("../src/components/layout/AppShell.tsx", import.meta.url), "utf8");
  const header = await readFile(new URL("../src/components/layout/DashboardHeader.tsx", import.meta.url), "utf8");

  await t.test("Desktop sidebar widths follow the existing expanded and collapsed sizes", () => {
    assert.match(shell, /sidebarCollapsed \? 68 : 240/);
    assert.match(shell, /showSidebar \? "flex-row" : "flex-col"/);
  });

  await t.test("Tablet and mobile top navigation expose the navigation drawer", () => {
    assert.match(shell, /viewportWidth < 1024/);
    assert.match(shell, /viewportWidth < 768/);
    assert.match(header, /lg:hidden/);
    assert.match(shell, /aria-modal=\{mobileDrawerOpen\}/);
  });
});

test("AppShell Keyboard Navigation: Shortcut Detection Contract", async (t) => {
  function isSearchShortcut(e) {
    return (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k";
  }

  function isSidebarToggleShortcut(e) {
    return (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b";
  }

  await t.test("Detects Ctrl+K and Cmd+K for Search palette", () => {
    assert.equal(isSearchShortcut({ ctrlKey: true, key: "k" }), true);
    assert.equal(isSearchShortcut({ metaKey: true, key: "K" }), true);
    assert.equal(isSearchShortcut({ ctrlKey: false, metaKey: false, key: "k" }), false);
  });

  await t.test("Detects Ctrl+B and Cmd+B for Sidebar collapse", () => {
    assert.equal(isSidebarToggleShortcut({ ctrlKey: true, key: "b" }), true);
    assert.equal(isSidebarToggleShortcut({ metaKey: true, key: "B" }), true);
    assert.equal(isSidebarToggleShortcut({ ctrlKey: true, key: "x" }), false);
  });
});

test("Application shell supports both desktop navigation layouts and a mobile drawer", async () => {
  const shell = await readFile(new URL("../src/components/layout/AppShell.tsx", import.meta.url), "utf8");
  const header = await readFile(new URL("../src/components/layout/DashboardHeader.tsx", import.meta.url), "utf8");
  const sidebar = await readFile(new URL("../src/components/layout/NavigationSidebar.tsx", import.meta.url), "utf8");
  assert.match(shell, /navigationLayout === "sidebar"/);
  assert.match(shell, /mobileDrawerOpen/);
  assert.match(shell, /motion-reduce:transition-none/);
  assert.match(shell, /<DashboardHeader[\s\S]*onNewChat/);
  assert.match(shell, /<NavigationSidebar/);
  assert.match(shell, /aria-label="Close navigation menu"[\s\S]*tabIndex=\{mobileDrawerOpen \? 0 : -1\}/);
  assert.match(header, /onOpenMobileNavigation/);
  assert.match(sidebar, /ThemeToggle/);
  assert.match(sidebar, /onOpenNewNotebook/);
  assert.match(sidebar, /label: "Notebooks"/);
  assert.match(header, /to="\/notebooks"/);
  assert.match(header, /New Chat/);
  assert.match(header, /Settings/);
  assert.match(header, /logout\(\)/);
});

test("Global application header stays above route content across authenticated shell layouts", async () => {
  const shell = await readFile(new URL("../src/components/layout/AppShell.tsx", import.meta.url), "utf8");
  const header = await readFile(new URL("../src/components/layout/DashboardHeader.tsx", import.meta.url), "utf8");
  const topBar = shell.indexOf("<DashboardHeader");
  const routeContent = shell.indexOf("<main");

  assert.ok(topBar >= 0 && routeContent > topBar, "global Top Bar must render before route content in document order");
  assert.match(shell, /isEdgeToEdgeWorkspace \? "h-dvh max-h-dvh overflow-hidden" : "min-h-dvh"/);
  assert.match(shell, /"flex-1 flex flex-col min-w-0 min-h-0"/);
  assert.match(shell, /"flex-1 min-h-0"/);
  assert.match(shell, /showSidebar \? "flex-row" : "flex-col"/);
  assert.match(header, /sticky top-0 z-20 w-full shrink-0/);
});

test("Navigation layout preference safely persists its versioned values", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };

  assert.equal(NAVIGATION_LAYOUT_STORAGE_KEY, "ai-academic-assistant:preferences:navigation-layout:v1");
  assert.equal(normalizeNavigationLayout("sidebar"), "sidebar");
  assert.equal(normalizeNavigationLayout("top-bar"), "top-bar");
  assert.equal(normalizeNavigationLayout("invalid"), "top-bar");
  assert.equal(readNavigationLayout(storage), "top-bar");
  writeNavigationLayout("sidebar", storage);
  assert.equal(readNavigationLayout(storage), "sidebar");
  assert.equal(readNavigationLayout(storage), "sidebar", "a fresh shell initialization sees the saved value");
  assert.equal(readNavigationLayout({ getItem: () => "stale-value" }), "top-bar");
  assert.equal(readNavigationLayout({ getItem: () => { throw new Error("blocked"); } }), "top-bar");
  assert.equal(readNavigationLayout(), "top-bar", "server-side or unavailable storage falls back to Top Bar");
  assert.doesNotThrow(() => writeNavigationLayout("sidebar", { getItem: () => null, setItem: () => { throw new Error("blocked"); } }));
});

test("Settings offers accessible Top Bar and Sidebar preference previews", async () => {
  const settings = await readFile(new URL("../src/pages/SettingsPage.tsx", import.meta.url), "utf8");
  assert.match(settings, /Navigation Layout/);
  assert.match(settings, /Top Bar/);
  assert.match(settings, /Sidebar/);
  assert.match(settings, /const selected = navigationLayout === layout/);
  assert.match(settings, /aria-pressed=\{selected\}/);
  assert.match(settings, /setNavigationLayout\(layout\)/);
});
