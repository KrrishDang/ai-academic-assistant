import React, { useState, useEffect } from "react";
import { FileQuestion, FileText } from "lucide-react";
import type { SourceResponse } from "@/lib/api";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type ExamDifficulty = "Easy" | "Medium" | "Hard" | "Mixed";

const MARK_PRESETS = [25, 50, 75, 100];
const DIFFICULTY_OPTIONS: ExamDifficulty[] = ["Easy", "Medium", "Hard", "Mixed"];

export interface ExamConfigModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  notebookTitle: string;
  sources: SourceResponse[];
  isGenerating: boolean;
  error: string | null;
  onGenerate: (payload: {
    title?: string;
    total_marks: number;
    question_types: string[];
    difficulty: ExamDifficulty;
    include_answer_key: boolean;
  }) => Promise<void> | void;
}

export function ExamConfigModal({
  open,
  onOpenChange,
  notebookTitle,
  sources,
  isGenerating,
  error,
  onGenerate,
}: ExamConfigModalProps) {
  const completedSources = sources.filter((s) => s.processing_status === "completed");
  const [title, setTitle] = useState("");
  const [marks, setMarks] = useState<number>(50);
  const [difficulty, setDifficulty] = useState<ExamDifficulty>("Mixed");
  const [questionTypes, setQuestionTypes] = useState<string[]>(["five_mark", "ten_mark"]);
  const [includeAnswerKey, setIncludeAnswerKey] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTitle("");
      setMarks(50);
      setDifficulty("Mixed");
      setQuestionTypes(["five_mark", "ten_mark"]);
      setIncludeAnswerKey(true);
      setLocalError(null);
    }
  }, [open]);

  const toggleType = (typeKey: string, checked: boolean) => {
    setQuestionTypes((prev) =>
      checked ? (prev.includes(typeKey) ? prev : [...prev, typeKey]) : prev.filter((t) => t !== typeKey),
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isGenerating || completedSources.length === 0) return;

    const numericMarks = Number(marks);
    if (!numericMarks || numericMarks <= 0 || numericMarks % 5 !== 0) {
      setLocalError("Total marks must be a positive multiple of 5 (e.g. 25, 50, 75, 100).");
      return;
    }
    if (questionTypes.length === 0) {
      setLocalError("Select at least one question type (5-mark or 10-mark).");
      return;
    }
    if (questionTypes.length === 1 && questionTypes[0] === "ten_mark" && numericMarks % 10 !== 0) {
      setLocalError("10-mark-only exams require total marks to be a multiple of 10.");
      return;
    }

    setLocalError(null);
    onGenerate({
      title: title.trim() || undefined,
      total_marks: numericMarks,
      question_types: questionTypes,
      difficulty,
      include_answer_key: includeAnswerKey,
    });
  };

  const combinedError = localError || error;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isGenerating) onOpenChange(nextOpen);
      }}
      title="Configure Exam Simulator"
      description="Construct a structured university examination paper grounded in your sources."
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
            Saved exam paper
          </Badge>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="exam-title-input" className="font-bold text-foreground block">
            Paper title (optional)
          </label>
          <Input
            id="exam-title-input"
            type="text"
            placeholder={`e.g. ${notebookTitle} End-Semester Exam`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={isGenerating}
          />
        </div>

        {/* Marks + Difficulty */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label htmlFor="exam-marks-input" className="font-bold text-foreground block">
              Total marks (multiple of 5)
            </label>
            <div className="flex items-center gap-1.5">
              {MARK_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => setMarks(preset)}
                  className={cn(
                    "px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer",
                    marks === preset
                      ? "bg-primary/15 border-primary text-primary font-bold"
                      : "bg-muted/40 border-border/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {preset}
                </button>
              ))}
              <Input
                id="exam-marks-input"
                type="number"
                step={5}
                min={5}
                max={100}
                value={marks}
                onChange={(e) => setMarks(Number(e.target.value))}
                disabled={isGenerating}
                className="h-8 w-20 text-xs"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="font-bold text-foreground block">Difficulty</label>
            <div
              role="radiogroup"
              aria-label="Exam difficulty"
              className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-muted/60 border border-border/60"
            >
              {DIFFICULTY_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  role="radio"
                  aria-checked={difficulty === opt}
                  disabled={isGenerating}
                  onClick={() => setDifficulty(opt)}
                  className={cn(
                    "px-1.5 py-1.5 rounded-lg text-[11px] transition-all cursor-pointer",
                    difficulty === opt
                      ? "bg-card text-foreground font-bold shadow-xs border border-primary/40"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Question Denominations */}
        <div className="space-y-2">
          <label className="font-bold text-foreground block">Question types</label>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={questionTypes.includes("five_mark")}
                onChange={(e) => toggleType("five_mark", e.target.checked)}
                disabled={isGenerating}
                className="rounded text-primary focus:ring-primary"
              />
              <span>5-Mark Questions</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={questionTypes.includes("ten_mark")}
                onChange={(e) => toggleType("ten_mark", e.target.checked)}
                disabled={isGenerating}
                className="rounded text-primary focus:ring-primary"
              />
              <span>10-Mark Questions</span>
            </label>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-medium cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={includeAnswerKey}
            onChange={(e) => setIncludeAnswerKey(e.target.checked)}
            disabled={isGenerating}
            className="rounded text-primary focus:ring-primary"
          />
          <span>Include model solutions and scoring criteria</span>
        </label>

        {combinedError && (
          <div
            role="alert"
            className="p-2.5 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-xs font-medium"
          >
            {combinedError}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-3 border-t border-border/60">
          <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1.5">
            <FileQuestion className="w-3.5 h-3.5 text-primary" />
            {marks} marks &bull; {difficulty}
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
