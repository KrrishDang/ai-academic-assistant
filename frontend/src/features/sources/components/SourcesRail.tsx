import React, { useState, useRef, useMemo } from "react";
import {
  FileText,
  Upload,
  Search,
  Loader2,
  X,
  FileUp,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ArrowUpDown,
} from "lucide-react";
import type { SourceResponse, ConversationResponse } from "@/lib/api";
import { SourceCard, getSourceFileIcon } from "./SourceCard";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

type SourceSortOption = "newest" | "name" | "size";
type SourceStatusFilter = "all" | "completed" | "pending";

interface SourcesRailProps {
  sources: SourceResponse[];
  highlightedSourceId: string | null;
  selectedSourceIds?: string[];
  onToggleSelectSource?: (sourceId: string) => void;
  onSelectAllSources?: (selectAll: boolean) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  uploadProgress: number | null;
  uploadError: string | null;
  onDismissUploadError: () => void;
  onUploadFile: (files: FileList | null) => Promise<void> | void;
  onViewSource: (source: SourceResponse) => void;
  onDeleteSource: (source: SourceResponse) => void;
  // Conversations integration (optional for backward compatibility)
  conversations?: ConversationResponse[];
  activeConversationId?: string | null;
  onSelectConversation?: (id: string) => void;
  onCreateConversation?: () => Promise<void> | void;
  onDeleteConversation?: (conv: ConversationResponse) => void;
  isCreatingChat?: boolean;
  className?: string;
}

export function SourcesRail({
  sources,
  highlightedSourceId,
  selectedSourceIds = [],
  onToggleSelectSource,
  onSelectAllSources,
  isCollapsed = false,
  onToggleCollapse,
  uploadProgress,
  uploadError,
  onDismissUploadError,
  onUploadFile,
  onViewSource,
  onDeleteSource,
  className = "",
}: SourcesRailProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SourceSortOption>("newest");
  const [statusFilter, setStatusFilter] = useState<SourceStatusFilter>("all");
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hasPendingSources = sources.some((s) => s.processing_status === "pending");

  const filteredAndSortedSources = useMemo(() => {
    const filtered = sources.filter((src) => {
      if (statusFilter === "completed" && src.processing_status !== "completed") return false;
      if (statusFilter === "pending" && src.processing_status === "completed") return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        src.display_title.toLowerCase().includes(q) ||
        Boolean(src.original_filename && src.original_filename.toLowerCase().includes(q))
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "name") {
        return a.display_title.localeCompare(b.display_title);
      }
      if (sortBy === "size") {
        return (b.file_size_bytes || 0) - (a.file_size_bytes || 0);
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [sources, searchQuery, sortBy, statusFilter]);

  const allSelected =
    sources.length > 0 && sources.every((src) => selectedSourceIds.includes(src.id));

  // Drag and drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadFile(e.dataTransfer.files);
    }
  };

  const hiddenFileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept=".pdf,.docx,.pptx,.txt"
      className="hidden"
      onChange={(e) => {
        onUploadFile(e.target.files);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }}
    />
  );

  /* ─── Collapsed Vertical Icon Rail ─────────────────────────────────────────── */
  if (isCollapsed) {
    return (
      <aside
        aria-label="Collapsed sources rail"
        className={cn(
          "w-14 shrink-0 border-r border-border/70 flex flex-col items-center py-3 gap-2.5 glass-panel-subtle transition-[width,opacity] duration-200 ease-out motion-reduce:transition-none opacity-95",
          className,
        )}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {hiddenFileInput}

        {onToggleCollapse && (
          <Tooltip content="Expand source panel" placement="right">
            <IconButton
              aria-label="Expand source panel"
              variant="ghost"
              size="default"
              onClick={onToggleCollapse}
              className="text-muted-foreground hover:text-foreground"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </IconButton>
          </Tooltip>
        )}

        <Tooltip content="Add sources" placement="right">
          <IconButton
            aria-label="Add sources"
            variant="lime"
            size="default"
            onClick={() => fileInputRef.current?.click()}
          >
            <Plus className="w-4 h-4" />
          </IconButton>
        </Tooltip>

        {sources.length > 0 && <div className="w-6 h-px bg-border/60 my-0.5" />}

        <div className="flex-1 overflow-y-auto overflow-x-hidden flex flex-col items-center gap-2 py-1 w-full">
          {sources.map((src) => {
            const isSelected = selectedSourceIds.includes(src.id);
            const isHighlighted = highlightedSourceId === src.id;
            return (
              <Tooltip
                key={src.id}
                content={src.display_title || src.original_filename || "Source document"}
                placement="right"
              >
                <button
                  type="button"
                  onClick={() => onViewSource(src)}
                  aria-label={`Inspect source ${src.display_title}`}
                  className={cn(
                    "relative w-9 h-9 rounded-xl border flex items-center justify-center transition-all cursor-pointer shrink-0",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    isHighlighted
                      ? "border-primary bg-primary/15 ring-2 ring-primary/30"
                      : isSelected
                      ? "border-primary/45 bg-card/80 hover:border-primary"
                      : "border-border/60 bg-card/40 opacity-75 hover:opacity-100 hover:border-border",
                  )}
                >
                  {getSourceFileIcon(src.original_filename || src.display_title)}
                  {isSelected && (
                    <span
                      className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-primary border border-background"
                      aria-hidden="true"
                    />
                  )}
                </button>
              </Tooltip>
            );
          })}
        </div>
      </aside>
    );
  }

  /* ─── Expanded Sources Rail ────────────────────────────────────────────────── */
  return (
    <aside
      aria-label="Sources panel"
      className={cn(
        "w-full xl:w-80 2xl:w-80 shrink-0 border-r border-border/70 flex flex-col glass-panel-subtle overflow-hidden transition-[width,opacity] duration-200 ease-out motion-reduce:transition-none opacity-100",
        className,
      )}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {hiddenFileInput}

      <div className="flex-1 flex flex-col min-h-0">
        {/* Sources Header */}
        <div className="p-3 pb-2.5 flex items-center justify-between gap-2 border-b border-border/40 shrink-0 bg-card/40 backdrop-blur-md">
          <div className="flex items-center gap-2 min-w-0">
            <span className="p-1 rounded-md bg-primary/10 text-primary shrink-0">
              <FileText className="w-4 h-4 text-primary" />
            </span>
            <h2 className="text-xs font-bold text-foreground uppercase tracking-wider truncate">
              Sources ({sources.length})
            </h2>
            {hasPendingSources && (
              <span
                className="flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 font-medium animate-pulse shrink-0"
                title="Background text extraction running"
              >
                <Loader2 className="w-2.5 h-2.5 animate-spin" />
                Syncing...
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              variant="lime"
              size="xs"
              onClick={() => fileInputRef.current?.click()}
              className="h-7 px-2.5 text-[11px] font-bold gap-1"
            >
              <Upload className="w-3 h-3" />
              <span>Add Source</span>
            </Button>

            {onToggleCollapse && (
              <Tooltip content="Collapse sources panel" placement="bottom">
                <IconButton
                  aria-label="Collapse sources panel"
                  variant="ghost"
                  size="sm"
                  onClick={onToggleCollapse}
                  className="hidden lg:inline-flex text-muted-foreground hover:text-foreground"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </IconButton>
              </Tooltip>
            )}
          </div>
        </div>

        {/* Filter, Sort & Select-All Controls */}
        {sources.length > 0 && (
          <div className="px-3 py-2 border-b border-border/40 shrink-0 bg-card/20 space-y-2">
            {sources.length > 1 && (
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    aria-label="Filter sources"
                    placeholder="Filter sources..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-background border border-border/60 rounded-lg pl-8 pr-7 py-1 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                  {searchQuery && (
                    <Tooltip content="Clear source filter" placement="bottom">
                      <button
                        type="button"
                        aria-label="Clear source filter"
                        onClick={() => setSearchQuery("")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary rounded"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </Tooltip>
                  )}
                </div>

                <div className="relative shrink-0">
                  <ArrowUpDown className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  <select
                    aria-label="Sort sources"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SourceSortOption)}
                    className="h-7 pl-6 pr-2 rounded-lg border border-border/60 bg-background text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                  >
                    <option value="newest">Newest</option>
                    <option value="name">A–Z</option>
                    <option value="size">Size</option>
                  </select>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 text-[11px]">
              {onSelectAllSources ? (
                <label className="inline-flex items-center gap-2 cursor-pointer text-muted-foreground hover:text-foreground font-medium">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(e) => onSelectAllSources(e.target.checked)}
                    aria-label="Select all sources"
                    className="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary accent-primary cursor-pointer"
                  />
                  <span>
                    Select all ({selectedSourceIds.length}/{sources.length})
                  </span>
                </label>
              ) : (
                <span className="text-muted-foreground font-medium">
                  {sources.length} loaded
                </span>
              )}

              {sources.length > 1 && (
                <div className="flex items-center gap-1">
                  {(["all", "completed"] as const).map((statusOpt) => (
                    <button
                      key={statusOpt}
                      type="button"
                      onClick={() => setStatusFilter(statusOpt)}
                      className={cn(
                        "px-1.5 py-0.5 rounded text-[10px] font-semibold capitalize transition-colors cursor-pointer",
                        statusFilter === statusOpt
                          ? "bg-primary/15 text-primary"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {statusOpt === "all" ? "All" : "Ready"}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Upload Progress Bar */}
        {uploadProgress !== null && (
          <div className="p-3 bg-muted/50 border-b border-border/60 space-y-1.5 shrink-0">
            <div className="flex justify-between text-[10px] font-semibold text-foreground">
              <span className="flex items-center gap-1.5">
                <Loader2 className="w-3 h-3 animate-spin text-primary" />
                Uploading document...
              </span>
              <span>{uploadProgress}%</span>
            </div>
            <div className="w-full bg-border/60 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-primary h-full transition-all duration-200"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        {/* Upload Error Banner */}
        {uploadError && (
          <div className="p-2.5 bg-destructive/10 border-b border-destructive/20 text-destructive text-[11px] font-medium flex items-center justify-between gap-2 shrink-0">
            <span className="truncate">{uploadError}</span>
            <Tooltip content="Dismiss upload error" placement="bottom">
              <button
                type="button"
                onClick={onDismissUploadError}
                className="p-1 hover:text-foreground shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary rounded"
                aria-label="Dismiss upload error"
              >
                <X className="w-3 h-3" />
              </button>
            </Tooltip>
          </div>
        )}

        {/* Drag and drop overlay banner */}
        {isDragOver && (
          <div className="p-4 m-2 border-2 border-dashed border-primary bg-primary/10 rounded-xl text-center space-y-1 animate-pulse">
            <FileUp className="w-6 h-6 mx-auto text-primary" />
            <p className="text-xs font-bold text-primary">Drop document to upload</p>
            <p className="text-[10px] text-muted-foreground">PDF, DOCX, PPTX, or TXT up to 20 MB</p>
          </div>
        )}

        {/* Sources List */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          {sources.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-6 text-center text-muted-foreground space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-muted/60 border border-border/60 flex items-center justify-center text-muted-foreground/80 shadow-xs">
                <Upload className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold text-foreground">No sources added yet</p>
                <p className="text-[11px] text-muted-foreground max-w-[220px] mx-auto leading-relaxed">
                  Uploading course materials is optional. Adding lecture slides, syllabus, or notes grounds discussions and AI study tools directly in your course.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 px-3 text-xs font-semibold gap-1.5"
              >
                <FileUp className="w-3.5 h-3.5" />
                <span>Upload Material</span>
              </Button>
              <p className="text-[10px] text-muted-foreground/60">
                Supported: PDF, DOCX, PPTX, TXT (&le; 20 MB)
              </p>
            </div>
          ) : filteredAndSortedSources.length === 0 ? (
            <div className="p-6 text-center text-muted-foreground text-xs">
              No sources matched &ldquo;{searchQuery}&rdquo;
            </div>
          ) : (
            filteredAndSortedSources.map((src) => (
              <SourceCard
                key={src.id}
                source={src}
                isHighlighted={highlightedSourceId === src.id}
                isSelected={selectedSourceIds.includes(src.id)}
                onToggleSelect={onToggleSelectSource}
                onView={onViewSource}
                onDelete={onDeleteSource}
              />
            ))
          )}
        </div>
      </div>
    </aside>
  );
}
