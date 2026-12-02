import { createContext } from "react";
import type { NavigationLayout } from "./navigationLayoutPreference";

export interface NavigationLayoutContextValue {
  navigationLayout: NavigationLayout;
  setNavigationLayout: (layout: NavigationLayout) => void;
}

export const NavigationLayoutContext = createContext<NavigationLayoutContextValue | null>(null);
