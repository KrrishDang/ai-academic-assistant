import React from "react";
import {
  FileText,
  FileCode,
  CheckCircle2,
  Clock,
  AlertCircle,
  Trash2,
  Eye,
  File,
} from "lucide-react";
import type { SourceResponse } from "@/lib/api";
import { formatBytes, formatRelativeTime, getFileExtension, cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";

interface SourceCardProps {
  source: SourceResponse;
  isHighlighted?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (sourceId: string) => void;
  onView: (source: SourceResponse) => void;
  onDelete: (source: SourceResponse) => void;
  disabled?: boolean;
}

export function getSourceFileIcon(filenameOrTitle: string, className = "w-4 h-4 shrink-0") {
  const ext = getFileExtension(filenameOrTitle);
  switch (ext) {
    case ".pdf":
      return <FileText className={cn(className, "text-rose-500")} aria-hidden="true" />;
    case ".docx":
    case ".doc":
      return <FileText className={cn(className, "text-sky-500")} aria-hidden="true" />;
    case ".pptx":
    case ".ppt":
      return <FileText className={cn(className, "text-amber-500")} aria-hidden="true" />;
    case ".txt":
      return <FileCode className={cn(className, "text-emerald-500")} aria-hidden="true" />;
    default:
      return <File className={cn(className, "text-muted-foreground")} aria-hidden="true" />;
  }
}

export function SourceCard({
  source,
  isHighlighted = false,
  isSelected = false,
  onToggleSelect,
  onView,
  onDelete,
  disabled = false,
}: SourceCardProps) {
  const ext = getFileExtension(source.original_filename || source.display_title);

  const isPending = source.processing_status === "pending";
  const isFailed = source.processing_status === "failed";
  const isCompleted = source.processing_status === "completed";

  return (
    <div
      role="article"
      aria-label={`Source: ${source.display_title}`}
      className={cn(
        "group relative p-3 rounded-xl border transition-all duration-150 cursor-pointer",
        isHighlighted
          ? "border-primary bg-primary/10 ring-2 ring-primary/30 shadow-[0_0_15px_rgba(198,244,50,0.2)]"
          : isSelected
          ? "border-primary/45 bg-primary/[0.04] dark:bg-primary/[0.06] glass-card-interactive"
          : "glass-card-interactive hover:border-primary/40",
      )}
      onClick={() => onView(source)}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          {onToggleSelect && (
            <div
              className="pt-1 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => onToggleSelect(source.id)}
                aria-label={`Select source ${source.display_title}`}
                className="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary cursor-pointer accent-primary"
              />
            </div>
          )}

          <div className="mt-0.5 p-1.5 rounded-lg bg-muted/60 border border-border/40 shrink-0">
            {getSourceFileIcon(source.original_filename || source.display_title)}
          </div>

          <div className="min-w-0 flex-1">
            <h4
              className="text-xs font-semibold text-foreground truncate group-hover:text-primary transition-colors"
              title={source.display_title}
            >
              {source.display_title}
            </h4>

            <div className="flex items-center gap-1.5 mt-1 text-[11px] text-muted-foreground flex-wrap">
              <span>{formatBytes(source.file_size_bytes)}</span>
              <span>&bull;</span>
              <span className="uppercase text-[10px] font-medium tracking-wide">
                {ext ? ext.replace(".", "") : source.source_type}
              </span>
              <span>&bull;</span>
              <span className="text-[10px]">{formatRelativeTime(source.created_at)}</span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div
          className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100 transition-opacity shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <Tooltip content="Inspect source document" placement="top">
            <button
              type="button"
              onClick={() => onView(source)}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label={`View details for ${source.display_title}`}
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          </Tooltip>
          <Tooltip content="Delete source" placement="top">
            <button
              type="button"
              onClick={() => onDelete(source)}
              disabled={disabled}
              className="p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label={`Delete ${source.display_title}`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Processing Status Footer */}
      <div className="mt-2.5 pt-2 border-t border-border/40 flex items-center justify-between text-[11px]">
        {isCompleted && (
          <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            <span>Ready for grounding</span>
          </span>
        )}

        {isPending && (
          <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium animate-pulse">
            <Clock className="w-3 h-3 shrink-0" />
            <span>Extracting text...</span>
          </span>
        )}

        {isFailed && (
          <span
            className="inline-flex items-center gap-1.5 text-destructive font-medium truncate max-w-full"
            title={source.error_message || "Processing failed"}
          >
            <AlertCircle className="w-3 h-3 shrink-0" />
            <span className="truncate">
              {source.error_message ? `Failed: ${source.error_message}` : "Processing failed"}
            </span>
          </span>
        )}

        {source.processing_status && (
          <Badge
            variant={
              isCompleted
                ? "secondary"
                : isPending
                ? "outline"
                : "destructive"
            }
            className="text-[9px] px-1.5 py-0 uppercase font-semibold tracking-wider ml-auto"
          >
            {source.processing_status}
          </Badge>
        )}
      </div>
    </div>
  );
}
