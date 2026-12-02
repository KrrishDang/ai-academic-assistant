import React, { useState, useEffect } from "react";
import { BookMarked, Sparkles, FileText } from "lucide-react";
import type { SourceResponse } from "@/lib/api";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

const GUIDE_TOPIC_CHIPS = [
  "Core definitions & terminology",
  "Formulas, proofs & derivations",
  "Exam revision & key comparisons",
  "Step-by-step mechanisms",
];

export interface StudyGuideConfigModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  notebookTitle: string;
  sources: SourceResponse[];
  initialFocus?: string;
  isGenerating: boolean;
  error: string | null;
  onGenerate: (payload: { title?: string; focus_topics?: string[] }) => Promise<void> | void;
}

export function StudyGuideConfigModal({
  open,
  onOpenChange,
  notebookTitle,
  sources,
  initialFocus = "",
  isGenerating,
  error,
  onGenerate,
}: StudyGuideConfigModalProps) {
  const completedSources = sources.filter((s) => s.processing_status === "completed");
  const [title, setTitle] = useState("");
  const [focusTopicsText, setFocusTopicsText] = useState("");

  useEffect(() => {
    if (open) {
      setTitle("");
      setFocusTopicsText(initialFocus);
    }
  }, [open, initialFocus]);

  const handleChipClick = (chip: string) => {
    setFocusTopicsText((prev) => {
      const existing = prev
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (existing.some((item) => item.toLowerCase() === chip.toLowerCase())) {
        return prev;
      }
      return existing.length > 0 ? `${existing.join(", ")}, ${chip}` : chip;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isGenerating || completedSources.length === 0) return;

    const focusList = focusTopicsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    onGenerate({
      title: title.trim() || undefined,
      focus_topics: focusList.length > 0 ? focusList : undefined,
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isGenerating) onOpenChange(nextOpen);
      }}
      title="Generate Interactive Report"
      description="Synthesize structured multi-chapter study notes grounded across your course documents."
      className="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-border/60 bg-muted/25 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-primary shrink-0" />
            <span className="font-semibold text-foreground truncate">
              {completedSources.length}{" "}
              {completedSources.length === 1 ? "completed source" : "completed sources"} ready
            </span>
          </div>
          <Badge variant="outline" className="text-[10px] shrink-0">
            Saved report
          </Badge>
        </div>

        {completedSources.length === 0 && (
          <div className="p-3 rounded-xl border border-dashed border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[11px]">
            Upload and process at least one course document in Sources before generating a saved study guide.
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="guide-title-input" className="font-bold text-foreground block">
            Report title (optional)
          </label>
          <Input
            id="guide-title-input"
            type="text"
            placeholder={`e.g. ${notebookTitle} Study Guide`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={isGenerating}
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="guide-focus-input" className="font-bold text-foreground block">
            Focus topics (optional, comma-separated)
          </label>
          <Textarea
            id="guide-focus-input"
            rows={2}
            placeholder="e.g. Memory Management, Virtual Memory, Paging"
            value={focusTopicsText}
            onChange={(e) => setFocusTopicsText(e.target.value)}
            disabled={isGenerating}
            className="min-h-[60px]"
          />

          <div className="flex flex-wrap gap-1.5">
            {GUIDE_TOPIC_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={isGenerating}
                onClick={() => handleChipClick(chip)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-muted/60 hover:bg-primary/15 hover:text-primary border border-border/60 text-muted-foreground transition-colors cursor-pointer"
              >
                <Sparkles className="w-2.5 h-2.5 shrink-0" />
                <span>{chip}</span>
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="p-2.5 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-xs font-medium"
          >
            {error}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-3 border-t border-border/60">
          <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1.5">
            <BookMarked className="w-3.5 h-3.5 text-primary" />
            Structured Markdown + TOC
          </span>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={isGenerating}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="lime"
              isLoading={isGenerating}
              disabled={completedSources.length === 0}
            >
              Generate now
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
