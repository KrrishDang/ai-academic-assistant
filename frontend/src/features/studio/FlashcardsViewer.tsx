import React, { useState, useEffect, useRef } from "react";
import {
  BookMarked,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  HelpCircle,
  Loader2,
  Maximize2,
  Minimize2,
  MoreVertical,
  RotateCcw,
  RotateCw,
  Shuffle,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { explainSimply } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, type DropdownItem } from "@/components/ui/dropdown";
import { Tooltip } from "@/components/ui/tooltip";
import { MarkdownContent } from "@/components/ui/MarkdownContent";
import { cn } from "@/lib/utils";
import { escapeHtml, openSafeHtmlDocumentTab } from "./viewerUtils";

export interface FlashcardViewerCard {
  front: string;
  back: string;
  difficulty?: string;
  topic?: string | null;
  source_reference?: string | null;
}

export type CardGrade = "correct" | "incorrect";

export interface FlashcardsViewerProps {
  title: string;
  cards: FlashcardViewerCard[];
  sourceReferences?: Array<{ source_id: string; title: string }> | null;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onClose: () => void;
  onSourceClick?: (sourceId: string) => void;
  onDelete?: () => void;
  // Lifted state so Embedded <-> Expanded preserves index, flip, and grading progress
  cardIndex: number;
  onCardIndexChange: (index: number) => void;
  isFlipped: boolean;
  onFlippedChange: (flipped: boolean) => void;
  grades: Record<number, CardGrade>;
  onGradeChange: (index: number, grade: CardGrade | undefined) => void;
  onResetGrades: () => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return false;
}

export function FlashcardsViewer({
  title,
  cards,
  sourceReferences,
  isExpanded,
  onToggleExpand,
  onClose,
  onSourceClick,
  onDelete,
  cardIndex,
  onCardIndexChange,
  isFlipped,
  onFlippedChange,
  grades,
  onGradeChange,
  onResetGrades,
}: FlashcardsViewerProps) {
  const shouldReduceMotion = useReducedMotion();
  const [deckOrder, setDeckOrder] = useState<number[]>(() => cards.map((_, i) => i));
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);

  // Real AI explanation via /generate/explain-simply
  const [explaining, setExplaining] = useState(false);
  const [explanationText, setExplanationText] = useState("");
  const [explanationError, setExplanationError] = useState<string | null>(null);
  const explainAbortRef = useRef<AbortController | null>(null);
  const cardsSignature = cards.map((c) => `${c.front}\u0000${c.back}`).join("\u0001");

  // Reset deck order only when deck content itself changes (preserves shuffle across flips/grades)
  useEffect(() => {
    setDeckOrder(cards.map((_, i) => i));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardsSignature]);

  // Abort ongoing explain when navigating cards or unmounting
  useEffect(() => {
    explainAbortRef.current?.abort();
    setExplaining(false);
    setExplanationText("");
    setExplanationError(null);
  }, [cardIndex]);

  useEffect(() => {
    return () => {
      explainAbortRef.current?.abort();
    };
  }, []);

  const safeIndex = Math.min(Math.max(cardIndex, 0), Math.max(0, deckOrder.length - 1));
  const actualCardIdx = deckOrder[safeIndex] ?? 0;
  const currentCard = cards[actualCardIdx] || cards[0];

  const correctCount = Object.values(grades).filter((g) => g === "correct").length;
  const incorrectCount = Object.values(grades).filter((g) => g === "incorrect").length;
  const currentGrade = grades[actualCardIdx];
  const progressPercent = cards.length > 0 ? Math.round(((safeIndex + 1) / cards.length) * 100) : 0;

  const goPrevious = () => {
    if (safeIndex <= 0) return;
    onCardIndexChange(safeIndex - 1);
    onFlippedChange(false);
  };

  const goNext = () => {
    if (safeIndex + 1 >= cards.length) return;
    onCardIndexChange(safeIndex + 1);
    onFlippedChange(false);
  };

  const handleGrade = (grade: CardGrade) => {
    onGradeChange(actualCardIdx, grade);
    if (safeIndex + 1 < cards.length) {
      onCardIndexChange(safeIndex + 1);
      onFlippedChange(false);
    }
  };

  const handleShuffle = () => {
    const nextOrder = [...deckOrder];
    for (let i = nextOrder.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [nextOrder[i], nextOrder[j]] = [nextOrder[j], nextOrder[i]];
    }
    setDeckOrder(nextOrder);
    onCardIndexChange(0);
    onFlippedChange(false);
  };

  const handleCopyCard = (mode: "question" | "answer" | "both") => {
    if (!currentCard) return;
    const text =
      mode === "question"
        ? currentCard.front
        : mode === "answer"
        ? currentCard.back
        : `Q: ${currentCard.front}\n\nA: ${currentCard.back}`;
    navigator.clipboard.writeText(text);
    setCopiedCard(true);
    setTimeout(() => setCopiedCard(false), 1800);
  };

  const handleExplainCard = async () => {
    if (!currentCard) return;
    if (explaining) {
      explainAbortRef.current?.abort();
      setExplaining(false);
      return;
    }

    setExplaining(true);
    setExplanationText("");
    setExplanationError(null);
    const controller = new AbortController();
    explainAbortRef.current = controller;

    try {
      const promptPayload = `Flashcard Question: ${currentCard.front}\nFlashcard Answer: ${currentCard.back}\n${
        currentCard.topic ? `Topic: ${currentCard.topic}\n` : ""
      }Provide a concise, intuitive explanation and memory anchor for this concept.`;

      let acc = "";
      for await (const event of explainSimply({ extracted_text: promptPayload }, controller.signal)) {
        if (controller.signal.aborted) break;
        if (event.type === "delta" && event.text) {
          acc += event.text;
          setExplanationText(acc);
        } else if (event.type === "error") {
          setExplanationError(event.message || "Could not generate explanation.");
          break;
        }
      }
    } catch (err: unknown) {
      if (!controller.signal.aborted && !(err instanceof Error && err.name === "AbortError")) {
        setExplanationError(err instanceof Error ? err.message : "Failed to generate explanation.");
      }
    } finally {
      if (!controller.signal.aborted) {
        setExplaining(false);
        explainAbortRef.current = null;
      }
    }
  };

  const handleOpenInNewTab = () => {
    const cardsHtml = cards
      .map(
        (c, i) => `
      <div class="card">
        <div class="meta">Card ${i + 1}${c.difficulty ? ` &bull; ${escapeHtml(c.difficulty)}` : ""}</div>
        <div class="q"><strong>Q:</strong> ${escapeHtml(c.front)}</div>
        <div class="a"><strong>A:</strong> ${escapeHtml(c.back)}</div>
      </div>`,
      )
      .join("");

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)} — Flashcards</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 820px; margin: 2rem auto; padding: 0 1.25rem; background: #0B0B0C; color: #FAFAFA; }
    h1 { font-size: 1.4rem; margin-bottom: 1.25rem; }
    .card { background: #141416; border: 1px solid #27272E; border-radius: 12px; padding: 1rem 1.25rem; margin-bottom: 0.9rem; }
    .meta { font-size: 0.75rem; color: #A1A1A8; margin-bottom: 0.5rem; text-transform: uppercase; }
    .q { margin-bottom: 0.5rem; font-size: 0.95rem; }
    .a { color: #93C5FD; font-size: 0.9rem; }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)} (${cards.length} cards)</h1>
  ${cardsHtml}
</body>
</html>`;
    openSafeHtmlDocumentTab(html);
  };

  // Keyboard shortcuts: Space to flip, Left/Right arrows to navigate, Escape to exit expanded overlay
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) {
        return;
      }
      // Do not steal keys when a dropdown menu or stacked confirmation modal is open
      if (document.querySelector('[role="menu"]')) return;
      const openDialogs = document.querySelectorAll('[role="dialog"]').length;
      if (openDialogs > (isExpanded ? 1 : 0)) return;

      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        onFlippedChange(!isFlipped);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (safeIndex > 0) {
          onCardIndexChange(safeIndex - 1);
          onFlippedChange(false);
        }
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (safeIndex + 1 < cards.length) {
          onCardIndexChange(safeIndex + 1);
          onFlippedChange(false);
        }
      } else if (e.key === "Escape" && isExpanded) {
        e.preventDefault();
        onToggleExpand();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFlipped, safeIndex, cards.length, isExpanded, onCardIndexChange, onFlippedChange, onToggleExpand]);

  if (!currentCard) {
    return (
      <div className="p-6 text-center text-muted-foreground text-xs">
        No flashcards found in this deck.
      </div>
    );
  }

  const headerMoreItems: (DropdownItem | "separator")[] = [
    {
      id: "shuffle",
      label: "Shuffle deck",
      icon: <Shuffle className="w-3.5 h-3.5" />,
      onClick: handleShuffle,
    },
    {
      id: "reset",
      label: "Reset grading progress",
      icon: <RotateCcw className="w-3.5 h-3.5" />,
      onClick: () => {
        onResetGrades();
        onCardIndexChange(0);
        onFlippedChange(false);
      },
    },
    {
      id: "new-tab",
      label: "Open in new tab",
      icon: <ExternalLink className="w-3.5 h-3.5" />,
      onClick: handleOpenInNewTab,
    },
  ];
  if (onDelete) {
    headerMoreItems.push("separator", {
      id: "delete",
      label: "Delete deck",
      icon: <Trash2 className="w-3.5 h-3.5 text-destructive" />,
      destructive: true,
      onClick: onDelete,
    });
  }

  const cardMenuItems: DropdownItem[] = [
    {
      id: "copy-qa",
      label: copiedCard ? "Copied!" : "Copy Q&A",
      icon: <Copy className="w-3.5 h-3.5" />,
      onClick: () => handleCopyCard("both"),
    },
    {
      id: "explain-card",
      label: "Explain concept",
      icon: <HelpCircle className="w-3.5 h-3.5" />,
      onClick: handleExplainCard,
    },
    {
      id: "reset-grade",
      label: "Clear card mark",
      icon: <RotateCcw className="w-3.5 h-3.5" />,
      onClick: () => onGradeChange(actualCardIdx, undefined),
    },
  ];

  const viewerContent = (
    <div
      className={cn(
        "flex flex-col min-h-0 bg-background/95",
        isExpanded
          ? "w-full max-w-4xl max-h-[92vh] rounded-2xl border border-border/80 dark:border-white/10 glass-panel shadow-2xl overflow-hidden"
          : "h-full flex-1 overflow-hidden",
      )}
    >
      {/* ─── Header ─────────────────────────────────────────────── */}
      <header className="px-3.5 py-2.5 border-b border-border/70 glass-panel-subtle flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
            <span>Studio</span>
            <ChevronRight className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span className="text-primary">Flashcards</span>
          </div>
          <h3 className="text-xs sm:text-sm font-bold text-foreground truncate mt-0.5" title={title}>
            {title}
          </h3>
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

          <Tooltip content="Open flashcards in new tab" placement="bottom">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleOpenInNewTab}
              className="h-7 w-7 hidden sm:inline-flex"
              aria-label="Open flashcards in new tab"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </Button>
          </Tooltip>

          <Tooltip content={isExpanded ? "Collapse viewer" : "Expand flashcards viewer"} placement="bottom">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onToggleExpand}
              className="h-7 w-7"
              aria-label={isExpanded ? "Collapse flashcards viewer" : "Expand flashcards viewer"}
            >
              {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </Button>
          </Tooltip>

          <Tooltip content="More flashcard deck options" placement="bottom">
            <div className="inline-flex">
              <DropdownMenu
                placement="bottom-right"
                items={headerMoreItems}
                trigger={
                  <span
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted/70 hover:text-foreground transition-colors"
                    aria-label="More flashcard deck options"
                  >
                    <MoreVertical className="w-3.5 h-3.5" />
                  </span>
                }
              />
            </div>
          </Tooltip>

          <Tooltip content="Close flashcards viewer" placement="bottom">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="h-7 w-7"
              aria-label="Close flashcards viewer"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </Tooltip>
        </div>
      </header>

      {/* Sources Drawer */}
      {sourcesOpen && sourceReferences && sourceReferences.length > 0 && (
        <div className="px-4 py-2 border-b border-border/60 bg-muted/30 flex flex-wrap items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mr-1">
            Sources:
          </span>
          {sourceReferences.map((src) => (
            <button
              key={src.source_id}
              type="button"
              onClick={() => onSourceClick?.(src.source_id)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-card hover:bg-primary/10 border border-border/70 text-foreground hover:text-primary transition-colors cursor-pointer max-w-[200px] truncate"
            >
              <BookMarked className="w-3 h-3 text-primary shrink-0" />
              <span className="truncate">{src.title}</span>
            </button>
          ))}
        </div>
      )}

      {/* ─── Scrollable Flashcard Stage ──────────────────────────── */}
      <div className="flex-1 overflow-y-auto min-h-0 p-3.5 sm:p-6 space-y-4">
        {/* Shortcut instruction & grading stats */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="text-muted-foreground font-medium">
            Press Space to flip, ← / → to navigate
          </span>

          <div className="flex items-center gap-2 font-semibold">
            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{correctCount} correct</span>
            </span>
            <span className="text-border">&bull;</span>
            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{incorrectCount} review</span>
            </span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1">
          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-200"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Interactive 3D Flip Card */}
        <div className="perspective-1000 w-full max-w-2xl mx-auto">
          <div
            className={cn(
              "relative w-full preserve-3d",
              shouldReduceMotion ? "transition-none" : "transition-transform duration-300 ease-out",
              isFlipped && !shouldReduceMotion && "rotate-y-180",
            )}
          >
            {/* ── QUESTION FACE (Neutral charcoal/grey surface) ── */}
            <div
              aria-hidden={isFlipped}
              className={cn(
                "w-full rounded-2xl border p-5 sm:p-7 flex flex-col justify-between shadow-lg",
                isExpanded ? "min-h-[290px]" : "min-h-[220px]",
                "bg-slate-100 border-slate-300 text-slate-900 dark:bg-[#1C1C21] dark:border-white/15 dark:text-[#FAFAFA]",
                shouldReduceMotion
                  ? isFlipped
                    ? "hidden"
                    : "flex"
                  : cn("backface-hidden", isFlipped && "pointer-events-none"),
              )}
            >
              {/* Top Row: Counter + Difficulty + Card Menu */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold opacity-80">
                    Card {safeIndex + 1} of {cards.length}
                  </span>
                  {currentCard.difficulty && (
                    <Badge variant="outline" className="text-[9px] uppercase">
                      {currentCard.difficulty}
                    </Badge>
                  )}
                  {currentGrade && (
                    <Badge
                      variant={currentGrade === "correct" ? "success" : "outline"}
                      className="text-[9px] uppercase gap-1"
                    >
                      {currentGrade === "correct" ? "Marked correct" : "Needs review"}
                    </Badge>
                  )}
                </div>

                <div onClick={(e) => e.stopPropagation()}>
                  <Tooltip content="Card actions" placement="left">
                    <div className="inline-flex">
                      <DropdownMenu
                        placement="bottom-right"
                        items={cardMenuItems}
                        trigger={
                          <span
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                            aria-label="Card actions"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </span>
                        }
                      />
                    </div>
                  </Tooltip>
                </div>
              </div>

              {/* Center Question */}
              <div
                role="button"
                tabIndex={isFlipped ? -1 : 0}
                onClick={() => onFlippedChange(true)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onFlippedChange(true);
                  }
                }}
                aria-label="Question card face, activate to reveal answer"
                className="my-4 flex-1 flex flex-col items-center justify-center text-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl p-2"
              >
                {currentCard.topic && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-primary mb-2">
                    {currentCard.topic}
                  </span>
                )}
                <p className={cn("font-bold leading-relaxed", isExpanded ? "text-base sm:text-lg" : "text-sm")}>
                  {currentCard.front}
                </p>
              </div>

              {/* Bottom See Answer Action */}
              <div className="flex items-center justify-between pt-2 border-t border-black/10 dark:border-white/10">
                <span className="text-[10px] opacity-70">Question</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onFlippedChange(true)}
                  className="h-7 px-3 text-[11px] font-semibold gap-1.5"
                >
                  <RotateCw className="w-3 h-3" />
                  <span>See answer</span>
                </Button>
              </div>
            </div>

            {/* ── ANSWER FACE (Distinct blue surface) ── */}
            <div
              aria-hidden={!isFlipped}
              className={cn(
                "w-full rounded-2xl border p-5 sm:p-7 flex flex-col justify-between shadow-lg",
                isExpanded ? "min-h-[290px]" : "min-h-[220px]",
                "bg-sky-50 border-sky-300 text-sky-950 dark:bg-[#0F2942] dark:border-sky-400/35 dark:text-sky-50",
                shouldReduceMotion
                  ? isFlipped
                    ? "flex"
                    : "hidden"
                  : cn("absolute inset-0 backface-hidden rotate-y-180", !isFlipped && "pointer-events-none"),
              )}
            >
              {/* Top Row */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-sky-700 dark:text-sky-300">
                    Answer &bull; {safeIndex + 1} / {cards.length}
                  </span>
                  {currentCard.source_reference && (
                    <Badge variant="outline" className="text-[9px] border-sky-400/40 text-sky-800 dark:text-sky-200 max-w-[160px] truncate">
                      {currentCard.source_reference}
                    </Badge>
                  )}
                </div>

                <div onClick={(e) => e.stopPropagation()}>
                  <Tooltip content="Answer card actions" placement="left">
                    <div className="inline-flex">
                      <DropdownMenu
                        placement="bottom-right"
                        items={cardMenuItems}
                        trigger={
                          <span
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg hover:bg-sky-500/15 transition-colors"
                            aria-label="Answer card actions"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </span>
                        }
                      />
                    </div>
                  </Tooltip>
                </div>
              </div>

              {/* Center Answer */}
              <div
                role="button"
                tabIndex={isFlipped ? 0 : -1}
                onClick={() => onFlippedChange(false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onFlippedChange(false);
                  }
                }}
                aria-label="Answer card face, activate to return to question"
                className="my-4 flex-1 flex flex-col items-center justify-center text-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-xl p-2 overflow-y-auto"
              >
                <p className={cn("font-semibold leading-relaxed", isExpanded ? "text-base" : "text-xs sm:text-sm")}>
                  {currentCard.back}
                </p>
              </div>

              {/* Bottom Explain + Flip Back */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-sky-300/60 dark:border-sky-400/20">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExplainCard}
                  className="h-7 px-2.5 text-[11px] font-semibold gap-1 border-sky-400/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-900 dark:text-sky-100"
                >
                  {explaining ? (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3 h-3" />
                      <span>Explain</span>
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onFlippedChange(false)}
                  className="h-7 px-2.5 text-[11px] text-sky-800 dark:text-sky-200 hover:bg-sky-500/15"
                >
                  <RotateCw className="w-3 h-3 mr-1" />
                  <span>Question</span>
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* ─── Primary Controls: Previous, Incorrect, Correct, Next ── */}
        <div className="flex flex-wrap items-center justify-center gap-2 max-w-2xl mx-auto pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={safeIndex === 0}
            onClick={goPrevious}
            className="h-8 px-3 text-xs font-semibold gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Previous</span>
          </Button>

          <Button
            type="button"
            variant={currentGrade === "incorrect" ? "destructive" : "outline"}
            size="sm"
            onClick={() => handleGrade("incorrect")}
            className={cn(
              "h-8 px-3 text-xs font-semibold gap-1",
              currentGrade !== "incorrect" && "text-amber-600 dark:text-amber-400 border-amber-500/40 hover:bg-amber-500/10",
            )}
          >
            <X className="w-3.5 h-3.5" />
            <span>Mark incorrect</span>
          </Button>

          <Button
            type="button"
            variant={currentGrade === "correct" ? "lime" : "outline"}
            size="sm"
            onClick={() => handleGrade("correct")}
            className={cn(
              "h-8 px-3 text-xs font-semibold gap-1",
              currentGrade !== "correct" && "text-emerald-600 dark:text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/10",
            )}
          >
            <Check className="w-3.5 h-3.5" />
            <span>Mark correct</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={safeIndex + 1 >= cards.length}
            onClick={goNext}
            className="h-8 px-3 text-xs font-semibold gap-1"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>

        {/* ─── AI Explanation Drawer (real /generate/explain-simply) ─ */}
        {(explaining || explanationText || explanationError) && (
          <div className="max-w-2xl mx-auto rounded-xl border border-sky-400/30 bg-card/80 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-foreground flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-primary" />
                Concept Explanation
              </span>
              <Tooltip content="Close explanation" placement="left">
                <button
                  type="button"
                  onClick={() => {
                    explainAbortRef.current?.abort();
                    setExplaining(false);
                    setExplanationText("");
                    setExplanationError(null);
                  }}
                  aria-label="Close explanation"
                  className="p-1 rounded text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
            </div>

            {explanationError ? (
              <p className="text-destructive text-xs">{explanationError}</p>
            ) : explanationText ? (
              <MarkdownContent content={explanationText} showCursor={explaining} />
            ) : (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                <span>Generating intuition breakdown...</span>
              </div>
            )}
          </div>
        )}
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
          {viewerContent}
        </motion.div>
      </div>
    );
  }

  return viewerContent;
}
