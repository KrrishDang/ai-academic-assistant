import React, { useState, useEffect } from "react";
import { Layers, Sparkles, FileText, Globe, AlignLeft } from "lucide-react";
import type { SourceResponse } from "@/lib/api";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type CardCountPreset = "fewer" | "standard" | "more";
export type CardDifficultyOption = "Easy" | "Medium" | "Hard" | "Mixed";

const COUNT_PRESETS: Array<{ id: CardCountPreset; label: string; count: number; hint: string }> = [
  { id: "fewer", label: "Fewer", count: 5, hint: "5 cards" },
  { id: "standard", label: "Standard", count: 10, hint: "10 cards" },
  { id: "more", label: "More", count: 20, hint: "20 cards" },
];

const DIFFICULTY_OPTIONS: CardDifficultyOption[] = ["Easy", "Medium", "Hard", "Mixed"];

const DECK_FOCUS_PRESETS = [
  "Key Definitions & Terminology",
  "Exam-Likely Concepts & Formulas",
  "Comparisons & Distinctions",
  "Core Principles & Applications",
];

export interface FlashcardsConfigSubmitPayload {
  title?: string;
  num_cards: number;
  difficulty: CardDifficultyOption;
}

export interface FlashcardsConfigModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  notebookTitle: string;
  sources: SourceResponse[];
  initialSelectedSourceIds: string[];
  isGenerating: boolean;
  error: string | null;
  onGenerate: (payload: FlashcardsConfigSubmitPayload) => Promise<void> | void;
}

export function FlashcardsConfigModal({
  open,
  onOpenChange,
  notebookTitle,
  sources,
  initialSelectedSourceIds,
  isGenerating,
  error,
  onGenerate,
}: FlashcardsConfigModalProps) {
  const completedSources = sources.filter((s) => s.processing_status === "completed");
  const selectedInRailCount = completedSources.filter((s) =>
    initialSelectedSourceIds.includes(s.id),
  ).length;

  const [countPreset, setCountPreset] = useState<CardCountPreset>("standard");
  const [difficulty, setDifficulty] = useState<CardDifficultyOption>("Medium");
  const [title, setTitle] = useState("");

  useEffect(() => {
    if (open) {
      setCountPreset("standard");
      setDifficulty("Medium");
      setTitle("");
    }
  }, [open]);

  const handleChipClick = (chip: string) => {
    setTitle(`${notebookTitle}: ${chip}`);
  };

  const activePreset = COUNT_PRESETS.find((p) => p.id === countPreset) || COUNT_PRESETS[1];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isGenerating || completedSources.length === 0) return;

    onGenerate({
      title: title.trim() || undefined,
      num_cards: activePreset.count,
      difficulty,
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isGenerating) onOpenChange(nextOpen);
      }}
      title="Customize Flashcards"
      description="Configure active-recall deck size, difficulty, grounding sources, and focus topic."
      className="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* Number of Cards + Difficulty Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="font-bold text-foreground block">Number of cards</label>
            <div
              role="radiogroup"
              aria-label="Number of cards"
              className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-muted/60 border border-border/60"
            >
              {COUNT_PRESETS.map((preset) => {
                const active = countPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={isGenerating}
                    onClick={() => setCountPreset(preset.id)}
                    className={cn(
                      "px-2 py-2 rounded-lg text-center transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      active
                        ? "bg-card text-foreground font-bold shadow-xs border border-primary/40"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span className="block text-[11px] leading-tight">{preset.label}</span>
                    <span className="block text-[9px] text-muted-foreground mt-0.5">{preset.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <label className="font-bold text-foreground block">Difficulty level</label>
            <div
              role="radiogroup"
              aria-label="Difficulty level"
              className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-muted/60 border border-border/60"
            >
              {DIFFICULTY_OPTIONS.map((opt) => {
                const active = difficulty === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={isGenerating}
                    onClick={() => setDifficulty(opt)}
                    className={cn(
                      "px-1.5 py-2 rounded-lg text-[11px] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      active
                        ? "bg-card text-foreground font-bold shadow-xs border border-primary/40"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Supported Format & Language Metadata */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-2.5 rounded-xl border border-border/60 bg-muted/30 flex items-center justify-between">
            <div className="flex items-center gap-2 text-muted-foreground">
              <AlignLeft className="w-3.5 h-3.5 text-primary shrink-0" />
              <span className="font-semibold text-foreground">Card format</span>
            </div>
            <Badge variant="outline" className="text-[10px]">
              Text only
            </Badge>
          </div>

          <div className="p-2.5 rounded-xl border border-border/60 bg-muted/30 flex items-center justify-between">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Globe className="w-3.5 h-3.5 text-primary shrink-0" />
              <span className="font-semibold text-foreground">Language</span>
            </div>
            <Badge variant="outline" className="text-[10px]">
              English
            </Badge>
          </div>
        </div>

        {/* Grounding Sources Summary (all completed workspace sources are synthesized) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-foreground">
              Grounding sources ({completedSources.length} ready)
            </span>
            {completedSources.length > 0 && (
              <span className="text-[10px] text-muted-foreground">
                {selectedInRailCount > 0 && selectedInRailCount < completedSources.length
                  ? `${selectedInRailCount} selected in rail • deck uses all ${completedSources.length}`
                  : `Uses all ${completedSources.length} completed sources`}
              </span>
            )}
          </div>

          {completedSources.length === 0 ? (
            <div className="p-3 rounded-xl border border-dashed border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[11px]">
              Upload and process at least one course document in the Sources panel to generate saved flashcards.
            </div>
          ) : (
            <div className="max-h-24 overflow-y-auto flex flex-wrap gap-1.5 p-2 rounded-xl border border-border/60 bg-muted/20">
              {completedSources.map((src) => (
                <span
                  key={src.id}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-card/70 border border-border/60 text-foreground text-[11px] font-medium max-w-full"
                  title={src.display_title}
                >
                  <FileText className="w-3 h-3 text-primary shrink-0" />
                  <span className="truncate max-w-[200px]">{src.display_title}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Deck Title + Quick Title Presets */}
        <div className="space-y-2">
          <label htmlFor="flashcards-deck-title" className="font-bold text-foreground block">
            Deck title &amp; focus label (optional)
          </label>
          <Input
            id="flashcards-deck-title"
            type="text"
            placeholder={`e.g. ${notebookTitle} Active Recall`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={isGenerating}
          />

          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {DECK_FOCUS_PRESETS.map((chip) => (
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

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 pt-3 border-t border-border/60">
          <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-primary" />
            {activePreset.count} cards &bull; {difficulty}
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
