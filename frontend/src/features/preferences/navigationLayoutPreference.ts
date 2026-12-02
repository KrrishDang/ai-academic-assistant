export type NavigationLayout = "top-bar" | "sidebar";

export interface NavigationLayoutStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export const NAVIGATION_LAYOUT_STORAGE_KEY =
  "ai-academic-assistant:preferences:navigation-layout:v1";

export function normalizeNavigationLayout(value: string | null): NavigationLayout {
  return value === "sidebar" ? "sidebar" : "top-bar";
}

function getStorage(): NavigationLayoutStorage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function readNavigationLayout(
  storage: NavigationLayoutStorage | undefined = getStorage(),
): NavigationLayout {
  if (!storage) return "top-bar";
  try {
    return normalizeNavigationLayout(storage.getItem(NAVIGATION_LAYOUT_STORAGE_KEY));
  } catch {
    return "top-bar";
  }
}

export function writeNavigationLayout(
  layout: NavigationLayout,
  storage: NavigationLayoutStorage | undefined = getStorage(),
): void {
  try {
    storage?.setItem(NAVIGATION_LAYOUT_STORAGE_KEY, normalizeNavigationLayout(layout));
  } catch {
    // Keep the current session usable when browser storage is unavailable.
  }
}
