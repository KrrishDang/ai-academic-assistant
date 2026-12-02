import { useContext } from "react";
import { NavigationLayoutContext } from "./navigationLayoutStore";

export function useNavigationLayout() {
  const context = useContext(NavigationLayoutContext);
  if (!context) {
    throw new Error("useNavigationLayout must be used inside NavigationLayoutProvider");
  }
  return context;
}
