import { AlertTriangle, CheckCircle2, Clock, FileText } from "lucide-react";
import type { SourceResponse } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface SourceGroundingSummaryProps {
  sources: SourceResponse[];
  badgeLabel: string;
  emptyWarning: string;
}

/**
 * Shared read-only summary of workspace sources shown inside creation modals
 * whose backend endpoints synthesize all completed notebook documents.
 */
export function SourceGroundingSummary({
  sources,
  badgeLabel,
  emptyWarning,
}: SourceGroundingSummaryProps) {
  const completedSources = sources.filter((s) => s.processing_status === "completed");
  const pendingCount = sources.filter((s) => s.processing_status === "pending").length;
  const failedCount = sources.filter((s) => s.processing_status === "failed").length;

  return (
    <div className="space-y-2">
      <div className="p-3 rounded-xl border border-border/60 bg-muted/25 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
          <span className="font-semibold text-foreground truncate">
            {completedSources.length}{" "}
            {completedSources.length === 1 ? "completed source" : "completed sources"} ready
          </span>
        </div>
        <Badge variant="outline" className="text-[10px] shrink-0">
          {badgeLabel}
        </Badge>
      </div>

      {sources.length > 0 && (
        <div className="max-h-24 overflow-y-auto flex flex-wrap gap-1.5 p-2 rounded-xl border border-border/60 bg-muted/20">
          {sources.map((src) => {
            const isCompleted = src.processing_status === "completed";
            const isFailed = src.processing_status === "failed";
            const title = src.display_title || src.original_filename || "Untitled source";
            return (
              <span
                key={src.id}
                className={cn(
                  "inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-medium max-w-full",
                  isCompleted
                    ? "bg-card/70 border-border/60 text-foreground"
                    : isFailed
                    ? "bg-destructive/10 border-destructive/30 text-destructive"
                    : "bg-muted/40 border-border/40 text-muted-foreground",
                )}
                title={title}
              >
                {isCompleted ? (
                  <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" aria-hidden="true" />
                ) : isFailed ? (
                  <AlertTriangle className="w-3 h-3 text-destructive shrink-0" aria-hidden="true" />
                ) : (
                  <Clock className="w-3 h-3 text-amber-500 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate max-w-[180px]">{title}</span>
                {!isCompleted && (
                  <span className="text-[9px] uppercase tracking-wide opacity-80">
                    ({src.processing_status})
                  </span>
                )}
              </span>
            );
          })}
        </div>
      )}

      {(pendingCount > 0 || failedCount > 0) && completedSources.length > 0 && (
        <p className="text-[10px] text-muted-foreground leading-relaxed">
          {pendingCount > 0 ? `${pendingCount} still processing` : ""}
          {pendingCount > 0 && failedCount > 0 ? " • " : ""}
          {failedCount > 0 ? `${failedCount} failed` : ""}
          {" — only completed sources will be included."}
        </p>
      )}

      {completedSources.length === 0 && (
        <div className="p-3 rounded-xl border border-dashed border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[11px]">
          {emptyWarning}
        </div>
      )}
    </div>
  );
}
