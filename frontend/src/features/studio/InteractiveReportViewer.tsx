import React, { useState, useMemo, useRef, useEffect, useLayoutEffect } from "react";
import {
  BookMarked,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  ListTree,
  Maximize2,
  Minimize2,
  MoreVertical,
  Trash2,
  X,
  AlertCircle,
} from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, type DropdownItem } from "@/components/ui/dropdown";
import { Tooltip } from "@/components/ui/tooltip";
import { MarkdownContent, extractMarkdownHeadings } from "@/components/ui/MarkdownContent";
import { cn } from "@/lib/utils";
import { escapeHtml, openSafeHtmlDocumentTab } from "./viewerUtils";

export interface ReportSourceRef {
  source_id: string;
  title: string;
}

export interface InteractiveReportViewerProps {
  title: string;
  subtitle?: string;
  breadcrumbLabel?: string;
  content: string;
  sourceReferences?: ReportSourceRef[] | null;
  truncated?: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onClose: () => void;
  onSourceClick?: (sourceId: string) => void;
  onDelete?: () => void;
}

export function InteractiveReportViewer({
  title,
  subtitle,
  breadcrumbLabel = "Interactive Report",
  content,
  sourceReferences,
  truncated = false,
  isExpanded,
  onToggleExpand,
  onClose,
  onSourceClick,
  onDelete,
}: InteractiveReportViewerProps) {
  const shouldReduceMotion = useReducedMotion();
  const headings = useMemo(() => extractMarkdownHeadings(content), [content]);

  const [tocOpen, setTocOpen] = useState<boolean>(true);
  const [sourcesOpen, setSourcesOpen] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(
    headings[0]?.id ?? null,
  );

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const savedScrollRatioRef = useRef<number>(0);

  // Reset active heading & scroll offset when switching or clearing report headings
  useEffect(() => {
    if (headings.length === 0) {
      setActiveHeadingId(null);
      return;
    }
    if (!activeHeadingId || !headings.some((h) => h.id === activeHeadingId)) {
      setActiveHeadingId(headings[0].id);
    }
  }, [headings, activeHeadingId]);

  useEffect(() => {
    savedScrollRatioRef.current = 0;
  }, [title]);

  // Escape collapses expanded overlay
  useEffect(() => {
    if (!isExpanded) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onToggleExpand();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isExpanded, onToggleExpand]);

  // Capture proportional scroll position before switching modes
  const handleToggleExpandClick = () => {
    const el = scrollContainerRef.current;
    if (el) {
      const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
      savedScrollRatioRef.current = el.scrollTop / maxScroll;
    }
    onToggleExpand();
  };

  // Restore proportional scroll position after mode switches
  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    el.scrollTop = savedScrollRatioRef.current * maxScroll;
  }, [isExpanded]);

  // Track active heading during scrolling
  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!container || headings.length === 0) return;

    const maxScroll = Math.max(1, container.scrollHeight - container.clientHeight);
    savedScrollRatioRef.current = container.scrollTop / maxScroll;

    const containerTop = container.getBoundingClientRect().top;
    let currentId: string | null = headings[0]?.id ?? null;

    for (const h of headings) {
      const node = container.querySelector<HTMLElement>(`#${CSS.escape(h.id)}`);
      if (!node) continue;
      const offsetTop = node.getBoundingClientRect().top - containerTop;
      if (offsetTop <= 80) {
        currentId = h.id;
      } else {
        break;
      }
    }
    if (currentId !== activeHeadingId) {
      setActiveHeadingId(currentId);
    }
  };

  const scrollToHeading = (headingId: string) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(`#${CSS.escape(headingId)}`);
    if (!target) return;

    target.scrollIntoView({
      behavior: shouldReduceMotion ? "auto" : "smooth",
      block: "start",
    });
    setActiveHeadingId(headingId);
  };

  const handleCopyMarkdown = () => {
    if (!content) return;
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadMarkdown = () => {
    if (!content) return;
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${title.replace(/[^a-z0-9]/gi, "_").toLowerCase() || "report"}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleOpenInNewTab = () => {
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)} — AI Academic Assistant</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 820px; margin: 2rem auto; padding: 0 1.25rem; line-height: 1.65; background: #0B0B0C; color: #FAFAFA; }
    header { border-bottom: 1px solid #27272E; padding-bottom: 1rem; margin-bottom: 1.5rem; }
    h1 { font-size: 1.5rem; margin: 0 0 0.25rem; }
    p.meta { font-size: 0.85rem; color: #A1A1A8; margin: 0; }
    pre { white-space: pre-wrap; word-break: break-word; font-family: inherit; background: #141416; padding: 1.25rem; border-radius: 12px; border: 1px solid #27272E; }
  </style>
</head>
<body>
  <header>
    <h1>${escapeHtml(title)}</h1>
    <p class="meta">AI Academic Assistant &bull; ${escapeHtml(breadcrumbLabel)}</p>
  </header>
  <pre>${escapeHtml(content)}</pre>
</body>
</html>`;
    openSafeHtmlDocumentTab(html);
  };

  const moreMenuItems: (DropdownItem | "separator")[] = [
    {
      id: "copy",
      label: copied ? "Copied Markdown" : "Copy Markdown",
      icon: copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />,
      onClick: handleCopyMarkdown,
    },
    {
      id: "download",
      label: "Download .md",
      icon: <Download className="w-3.5 h-3.5" />,
      onClick: handleDownloadMarkdown,
    },
    {
      id: "new-tab",
      label: "Open in new tab",
      icon: <ExternalLink className="w-3.5 h-3.5" />,
      onClick: handleOpenInNewTab,
    },
  ];

  if (onDelete) {
    moreMenuItems.push("separator", {
      id: "delete",
      label: "Delete report",
      icon: <Trash2 className="w-3.5 h-3.5 text-destructive" />,
      destructive: true,
      onClick: onDelete,
    });
  }

  const viewerBody = (
    <div
      className={cn(
        "flex flex-col min-h-0 bg-background/95",
        isExpanded
          ? "w-full max-w-6xl h-[92vh] rounded-2xl border border-border/80 dark:border-white/10 glass-panel shadow-2xl overflow-hidden"
          : "h-full flex-1 overflow-hidden",
      )}
    >
      {/* ─── Viewer Header ───────────────────────────────────────── */}
      <header className="px-3.5 py-2.5 border-b border-border/70 glass-panel-subtle flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
            <span>Studio</span>
            <ChevronRight className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span className="text-primary truncate">{breadcrumbLabel}</span>
          </div>
          <h3 className="text-xs sm:text-sm font-bold text-foreground truncate mt-0.5" title={title}>
            {title}
          </h3>
          {subtitle && (
            <p className="text-[10px] text-muted-foreground truncate">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {sourceReferences && sourceReferences.length > 0 && (
            <Button
              type="button"
              variant={sourcesOpen ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setSourcesOpen((prev) => !prev)}
              className="h-7 px-2 text-[11px] gap-1"
              aria-expanded={sourcesOpen}
              title="View grounding sources"
            >
              <FileText className="w-3.5 h-3.5 text-primary" />
              <span className="hidden sm:inline">Sources ({sourceReferences.length})</span>
            </Button>
          )}

          <Tooltip content="Open report in new tab" placement="bottom">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleOpenInNewTab}
              className="h-7 w-7 hidden sm:inline-flex"
              aria-label="Open report in new tab"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </Button>
          </Tooltip>

          <Tooltip content={isExpanded ? "Collapse viewer" : "Expand reader"} placement="bottom">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleToggleExpandClick}
              className="h-7 w-7"
              aria-label={isExpanded ? "Collapse viewer" : "Expand viewer"}
            >
              {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </Button>
          </Tooltip>

          <Tooltip content="More report options" placement="bottom">
            <div className="inline-flex">
              <DropdownMenu
                placement="bottom-right"
                items={moreMenuItems}
                trigger={
                  <span
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted/70 hover:text-foreground transition-colors"
                    aria-label="More report options"
                  >
                    <MoreVertical className="w-3.5 h-3.5" />
                  </span>
                }
              />
            </div>
          </Tooltip>

          <Tooltip content="Close report viewer" placement="bottom">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="h-7 w-7"
              aria-label="Close report viewer"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </Tooltip>
        </div>
      </header>

      {/* ─── Grounding Sources Drawer (when toggled) ─────────────── */}
      {sourcesOpen && sourceReferences && sourceReferences.length > 0 && (
        <div className="px-4 py-2.5 border-b border-border/60 bg-muted/30 flex flex-wrap items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mr-1">
            Grounding Sources:
          </span>
          {sourceReferences.map((src) => (
            <button
              key={src.source_id}
              type="button"
              onClick={() => onSourceClick?.(src.source_id)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-card hover:bg-primary/10 border border-border/70 text-foreground hover:text-primary transition-colors cursor-pointer max-w-[220px] truncate"
            >
              <BookMarked className="w-3 h-3 text-primary shrink-0" />
              <span className="truncate">{src.title}</span>
            </button>
          ))}
        </div>
      )}

      {truncated && (
        <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 text-amber-600 dark:text-amber-400 text-[11px] flex items-center gap-2 shrink-0">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Context budget reached: a balanced subset of source chunks was analyzed.</span>
        </div>
      )}

      {/* ─── Report Split Body: Collapsible TOC + Scrollable Content ─ */}
      <div
        className={cn(
          "flex-1 flex flex-col min-h-0 overflow-hidden",
          isExpanded && "md:flex-row",
        )}
      >
        {/* Table of Contents (if headings exist) */}
        {headings.length > 0 && (
          <div
            className={cn(
              "border-b border-border/60 bg-muted/20 shrink-0 flex flex-col",
              isExpanded && "md:border-b-0 md:border-r",
              isExpanded && tocOpen ? "md:w-64" : isExpanded ? "md:w-auto" : "w-full",
            )}
          >
            <button
              type="button"
              onClick={() => setTocOpen((prev) => !prev)}
              aria-expanded={tocOpen}
              className="w-full px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-bold text-foreground hover:bg-muted/50 transition-colors cursor-pointer shrink-0"
            >
              <span className="inline-flex items-center gap-1.5">
                <ListTree className="w-3.5 h-3.5 text-primary shrink-0" />
                <span>Contents ({headings.length})</span>
              </span>
              <ChevronDown
                className={cn(
                  "w-3.5 h-3.5 text-muted-foreground transition-transform duration-150",
                  !tocOpen && "-rotate-90",
                )}
              />
            </button>

            {tocOpen && (
              <nav
                aria-label="Report table of contents"
                className={cn(
                  "overflow-y-auto px-2 pb-2 space-y-0.5",
                  isExpanded ? "max-h-40 md:max-h-none md:flex-1" : "max-h-32",
                )}
              >
                {headings.map((heading) => {
                  const isActive = activeHeadingId === heading.id;
                  return (
                    <button
                      key={heading.id}
                      type="button"
                      onClick={() => scrollToHeading(heading.id)}
                      className={cn(
                        "w-full text-left px-2 py-1 rounded-lg text-[11px] transition-colors truncate cursor-pointer block",
                        heading.level >= 3 && "pl-4 text-[10px]",
                        heading.level === 4 && "pl-6",
                        isActive
                          ? "bg-primary/15 text-primary font-bold"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/60",
                      )}
                      title={heading.text}
                    >
                      {heading.text}
                    </button>
                  );
                })}
              </nav>
            )}
          </div>
        )}

        {/* Scrollable Report Content */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto min-h-0 p-4 sm:p-6 select-text"
        >
          <div className={cn("mx-auto", isExpanded ? "max-w-3xl" : "max-w-none")}>
            <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-border/50">
              <Badge variant="outline" className="text-[10px]">
                {headings.length} {headings.length === 1 ? "section" : "sections"}
              </Badge>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={handleCopyMarkdown}
                  className="gap-1"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={handleDownloadMarkdown}
                  className="gap-1"
                >
                  <Download className="w-3 h-3" />
                  <span>.md</span>
                </Button>
              </div>
            </div>

            <MarkdownContent content={content} />
          </div>
        </div>
      </div>
    </div>
  );

  if (isExpanded) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6"
      >
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: shouldReduceMotion ? 0.01 : 0.16 }}
          onClick={onToggleExpand}
          className="fixed inset-0 bg-background/80 backdrop-blur-md"
          aria-hidden="true"
        />
        <motion.div
          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
          animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
          transition={{ duration: shouldReduceMotion ? 0.01 : 0.18, ease: [0.23, 1, 0.32, 1] }}
          className="relative z-50 w-full flex justify-center"
        >
          {viewerBody}
        </motion.div>
      </div>
    );
  }

  return viewerBody;
}
