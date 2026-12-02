import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export type TooltipPlacement = "top" | "bottom" | "left" | "right";

export interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  placement?: TooltipPlacement;
  delayMs?: number;
  className?: string;
}

const VIEWPORT_PADDING = 8;
const TOOLTIP_OFFSET = 6;

/**
 * Accessible Tooltip component (The Academic Monolith).
 * Opens on mouse hover (after a short delay) and keyboard focus; closes on
 * pointer leave, blur, or Escape. Portals to document.body with viewport clamping
 * so tooltips inside overflow-hidden toolbars or near screen edges never clip.
 */
export function Tooltip({
  content,
  children,
  placement = "top",
  delayMs = 180,
  className,
}: TooltipProps) {
  const shouldReduceMotion = useReducedMotion();
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idRef = useRef(`tip-${Math.random().toString(36).substring(2, 9)}`);

  const showTooltip = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    timeoutRef.current = setTimeout(() => {
      setIsOpen(true);
    }, delayMs);
  };

  const hideTooltip = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setIsOpen(false);
  };

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    const tipEl = tipRef.current;
    if (!triggerEl || !tipEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const tipRect = tipEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let resolvedPlacement = placement;
    if (placement === "top" && triggerRect.top - tipRect.height - TOOLTIP_OFFSET < VIEWPORT_PADDING) {
      resolvedPlacement = "bottom";
    } else if (
      placement === "bottom" &&
      triggerRect.bottom + tipRect.height + TOOLTIP_OFFSET > vh - VIEWPORT_PADDING
    ) {
      resolvedPlacement = "top";
    } else if (
      placement === "left" &&
      triggerRect.left - tipRect.width - TOOLTIP_OFFSET < VIEWPORT_PADDING
    ) {
      resolvedPlacement = "right";
    } else if (
      placement === "right" &&
      triggerRect.right + tipRect.width + TOOLTIP_OFFSET > vw - VIEWPORT_PADDING
    ) {
      resolvedPlacement = "left";
    }

    let top = 0;
    let left = 0;

    if (resolvedPlacement === "top") {
      top = triggerRect.top - tipRect.height - TOOLTIP_OFFSET;
      left = triggerRect.left + triggerRect.width / 2 - tipRect.width / 2;
    } else if (resolvedPlacement === "bottom") {
      top = triggerRect.bottom + TOOLTIP_OFFSET;
      left = triggerRect.left + triggerRect.width / 2 - tipRect.width / 2;
    } else if (resolvedPlacement === "left") {
      top = triggerRect.top + triggerRect.height / 2 - tipRect.height / 2;
      left = triggerRect.left - tipRect.width - TOOLTIP_OFFSET;
    } else {
      top = triggerRect.top + triggerRect.height / 2 - tipRect.height / 2;
      left = triggerRect.right + TOOLTIP_OFFSET;
    }

    left = Math.max(VIEWPORT_PADDING, Math.min(left, vw - tipRect.width - VIEWPORT_PADDING));
    top = Math.max(VIEWPORT_PADDING, Math.min(top, vh - tipRect.height - VIEWPORT_PADDING));

    setCoords({ top, left });
  }, [placement]);

  useLayoutEffect(() => {
    if (!isOpen) {
      setCoords(null);
      return;
    }
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [isOpen, content, updatePosition]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        hideTooltip();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const portalContent =
    typeof document !== "undefined"
      ? createPortal(
          <AnimatePresence>
            {isOpen && (
              <motion.div
                ref={tipRef}
                id={idRef.current}
                role="tooltip"
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
                animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
                transition={{ duration: shouldReduceMotion ? 0.01 : 0.12, ease: [0.23, 1, 0.32, 1] }}
                style={{
                  position: "fixed",
                  top: coords ? `${coords.top}px` : "-9999px",
                  left: coords ? `${coords.left}px` : "-9999px",
                  visibility: coords ? "visible" : "hidden",
                }}
                className={cn(
                  "z-[100] pointer-events-none select-none rounded-md px-2 py-1 text-[11px] font-medium leading-tight whitespace-nowrap",
                  "bg-foreground text-background shadow-md",
                  className,
                )}
              >
                {content}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )
      : null;

  return (
    <div
      ref={triggerRef}
      className="relative inline-flex items-center"
      onMouseEnter={showTooltip}
      onMouseLeave={hideTooltip}
      onFocus={showTooltip}
      onBlur={hideTooltip}
      aria-describedby={isOpen ? idRef.current : undefined}
    >
      {children}
      {portalContent}
    </div>
  );
}
