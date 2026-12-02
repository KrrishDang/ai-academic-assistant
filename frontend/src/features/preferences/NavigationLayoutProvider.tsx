import React, { useCallback, useEffect, useMemo, useState } from "react";
import { NavigationLayoutContext } from "./navigationLayoutStore";
import {
  NAVIGATION_LAYOUT_STORAGE_KEY,
  readNavigationLayout,
  writeNavigationLayout,
  type NavigationLayout,
} from "./navigationLayoutPreference";

export function NavigationLayoutProvider({ children }: { children: React.ReactNode }) {
  const [navigationLayout, setNavigationLayoutState] = useState<NavigationLayout>(readNavigationLayout);

  const setNavigationLayout = useCallback((layout: NavigationLayout) => {
    setNavigationLayoutState(layout);
    writeNavigationLayout(layout);
  }, []);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === NAVIGATION_LAYOUT_STORAGE_KEY) {
        setNavigationLayoutState(readNavigationLayout());
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const value = useMemo(
    () => ({ navigationLayout, setNavigationLayout }),
    [navigationLayout, setNavigationLayout],
  );

  return (
    <NavigationLayoutContext.Provider value={value}>
      {children}
    </NavigationLayoutContext.Provider>
  );
}
