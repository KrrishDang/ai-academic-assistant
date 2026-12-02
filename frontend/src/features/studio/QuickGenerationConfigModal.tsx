import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, FileText, Sparkles } from "lucide-react";
import type { GenerationPayload, SourceResponse } from "@/lib/api";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface QuickToolModalMeta {
  id: string;
  name: string;
  shortName: string;
  category: string;
  description: string;
  badge: string;
}

export interface QuickGenerationConfigModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tool: QuickToolModalMeta | null;
  notebookId: string;
  notebookTitle: string;
  sources: SourceResponse[];
  initialSelectedSourceIds?: string[];
  onConfirm: (payload: GenerationPayload, groundingLabel: string) => void;
}

const QUICK_TOPIC_SUGGESTIONS = [
  "Core definitions & key terms",
  "Formulas & worked examples",
  "Exam revision highlights",
  "Compare & contrast mechanisms",
];

/**
 * Source Grounding & optional topic focus modal for quick Study Studio tools
 * (Notes, Summary, MCQ Quiz, Viva Prep, 5-Mark, 10-Mark, Explain Simply).
 * Only sends real `NotesGenerationRequest` fields (`source_id`, `notebook_id`, or `extracted_text`).
 */
export function QuickGenerationConfigModal({
  open,
  onOpenChange,
  tool,
  notebookId,
  notebookTitle,
  sources,
  initialSelectedSourceIds = [],
  onConfirm,
}: QuickGenerationConfigModalProps) {
  const completedSources = useMemo(
    () => sources.filter((s) => s.processing_status === "completed"),
    [sources],
  );
  const unavailableSources = useMemo(
    () => sources.filter((s) => s.processing_status !== "completed"),
    [sources],
  );

  const [sourceChoice, setSourceChoice] = useState<string>("all");
  const [topicFocus, setTopicFocus] = useState<string>("");

  useEffect(() => {
    if (!open) return;

    const selectedCompleted = completedSources.filter((s) =>
      initialSelectedSourceIds.includes(s.id),
    );
    if (selectedCompleted.length === 1) {
      setSourceChoice(selectedCompleted[0].id);
    } else if (completedSources.length > 0) {
      setSourceChoice("all");
    } else {
      setSourceChoice("custom");
    }
    setTopicFocus("");
  }, [open, completedSources, initialSelectedSourceIds]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (sourceChoice === "custom" || completedSources.length === 0) {
      const trimmedTopic = topicFocus.trim();
      const extractedText = trimmedTopic
        ? `Academic Subject: ${notebookTitle}. Topic: ${trimmedTopic}`
        : `Comprehensive overview of core concepts and topics in ${notebookTitle}`;
      const label = trimmedTopic
        ? `Topic focus: ${trimmedTopic}`
        : "General academic generation";
      onConfirm({ extracted_text: extractedText }, label);
      return;
    }

    if (sourceChoice === "all") {
      onConfirm(
        { notebook_id: notebookId },
        `Grounded in ${completedSources.length} ${
          completedSources.length === 1 ? "source" : "sources"
        }`,
      );
      return;
    }

    const pickedSource = completedSources.find((s) => s.id === sourceChoice);
    if (!pickedSource) {
      onConfirm(
        { notebook_id: notebookId },
        `Grounded in ${completedSources.length} ${
          completedSources.length === 1 ? "source" : "sources"
        }`,
      );
      return;
    }

    onConfirm(
      { source_id: pickedSource.id },
      `Source: ${pickedSource.display_title || pickedSource.original_filename}`,
    );
  };

  if (!tool) return null;

  const isCustomMode = sourceChoice === "custom" || completedSources.length === 0;
  const hasPending = unavailableSources.some((s) => s.processing_status === "pending");
  const hasFailed = unavailableSources.some((s) => s.processing_status === "failed");

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Configure ${tool.name}`}
      description={tool.description}
      className="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Source Grounding Context */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-foreground flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              Source Grounding
            </span>
            <Badge variant="outline" className="text-[10px]">
              {completedSources.length}{" "}
              {completedSources.length === 1 ? "source ready" : "sources ready"}
            </Badge>
          </div>

          {completedSources.length > 0 ? (
            <div className="space-y-2">
              <select
                aria-label="Select grounding source"
                value={sourceChoice}
                onChange={(e) => setSourceChoice(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl text-xs bg-muted/60 border border-border text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
              >
                <option value="all">
                  All Completed Sources ({completedSources.length} ready)
                </option>
                {completedSources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.display_title || s.original_filename} (ready)
                  </option>
                ))}
                <option value="custom">Custom topic only (no uploaded source)</option>
              </select>

              {unavailableSources.length > 0 && (
                <div className="max-h-20 overflow-y-auto flex flex-wrap gap-1.5 p-2 rounded-xl border border-border/50 bg-muted/20">
                  {unavailableSources.map((src) => {
                    const isFailed = src.processing_status === "failed";
                    return (
                      <span
                        key={src.id}
                        className={cn(
                          "inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px]",
                          isFailed
                            ? "border-destructive/30 bg-destructive/10 text-destructive"
                            : "border-border/50 bg-muted/40 text-muted-foreground",
                        )}
                      >
                        {isFailed ? (
                          <AlertTriangle className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <Clock className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate max-w-[160px]">
                          {src.display_title || src.original_filename}
                        </span>
                        <span>({src.processing_status})</span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="p-3 rounded-xl border border-dashed border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[11px] space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {sources.length === 0
                    ? "No documents uploaded yet."
                    : hasPending
                    ? "Sources are still processing."
                    : hasFailed
                    ? "Uploaded sources failed processing."
                    : "No completed sources available yet."}
                </span>
              </div>
              <p className="opacity-90 leading-relaxed">
                Enter an optional topic focus below to generate directly for {notebookTitle}, or upload and wait for a source document to finish processing.
              </p>
            </div>
          )}
        </div>

        {/* Optional Topic Focus */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="quick-topic-focus" className="font-bold text-foreground block">
              Optional topic focus
            </label>
            {!isCustomMode && (
              <span className="text-[10px] text-muted-foreground">
                Used when switching to Custom topic mode
              </span>
            )}
          </div>
          <Input
            id="quick-topic-focus"
            type="text"
            placeholder={
              isCustomMode
                ? `e.g. Core principles in ${notebookTitle}...`
                : "Optional topic (click a suggestion or enter custom focus)..."
            }
            value={topicFocus}
            onChange={(e) => {
              const val = e.target.value;
              setTopicFocus(val);
              if (val.trim() && completedSources.length > 0 && sourceChoice !== "custom") {
                // Keep explicit choice unless user wants custom-topic focus
              }
            }}
          />

          {isCustomMode ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {QUICK_TOPIC_SUGGESTIONS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setTopicFocus(chip)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-muted/60 hover:bg-primary/15 hover:text-primary border border-border/60 text-muted-foreground transition-colors cursor-pointer"
                >
                  <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>{chip}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground pt-0.5">
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" aria-hidden="true" />
                Selected source document content will be synthesized directly.
              </span>
              {topicFocus.trim() && (
                <button
                  type="button"
                  onClick={() => setSourceChoice("custom")}
                  className="text-primary font-semibold hover:underline shrink-0 cursor-pointer"
                >
                  Use topic only instead
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" variant="lime" size="sm" className="gap-1.5 font-bold">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Generate {tool.shortName}</span>
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
