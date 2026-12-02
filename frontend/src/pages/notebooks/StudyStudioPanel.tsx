import React, { useEffect, useState, useRef, useCallback } from "react";
import {
  GraduationCap,
  BookMarked,
  Layers,
  FileQuestion,
  RefreshCw,
  Trash2,
  Check,
  ChevronRight,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Maximize2,
  Minimize2,
  FileText,
  BookOpen,
  Award,
  CheckSquare,
  HelpCircle,
  Smile,
  PanelRightClose,
  PanelRightOpen,
  CheckCircle2,
  MoreVertical,
} from "lucide-react";

import {
  listNotebookStudyMaterials,
  generateStudyGuide,
  generateNotebookFlashcards,
  generateExamPaper,
  deleteStudyMaterial,
  generateNotes,
  generateSummary,
  generateFiveMarkAnswer,
  generateTenMarkAnswer,
  generateMcqs,
  generateVivaQuestions,
  explainSimply,
  type StudyMaterialResponse,
  type SourceResponse,
  type FlashcardsContent,
  type ExamPaperContent,
  type GenerationEvent,
  type GenerationPayload,
} from "@/lib/api";
import {
  findLatestMaterialForType,
  isCurrentSavedOutputRequest,
  mergeSavedMaterial,
  nextSavedOutputRequestVersion,
} from "@/features/studio/savedOutputs.mjs";
import { parseMCQResponse, parseVivaResponse } from "@/lib/jsonParser";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { DropdownMenu } from "@/components/ui/dropdown";
import { Tooltip } from "@/components/ui/tooltip";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import {
  FlashcardsConfigModal,
  StudyGuideConfigModal,
  ExamConfigModal,
  QuickGenerationConfigModal,
  InteractiveReportViewer,
  FlashcardsViewer,
  type CardGrade,
  type FlashcardsConfigSubmitPayload,
} from "@/features/studio";

export interface StudyStudioPanelProps {
  notebookId: string;
  notebookTitle: string;
  sources: SourceResponse[];
  selectedSourceIds?: string[];
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onSourceClick?: (sourceId: string) => void;
}

export type StudioCategory = "Notes & Reports" | "Exam Preparation" | "Learning & Revision";
type SavedOutputFilter = "all" | string;

export interface StudioToolDef {
  id: string;
  name: string;
  shortName: string;
  category: StudioCategory;
  description: string;
  badge: string;
  icon: React.ElementType;
  fn?: (input: GenerationPayload, signal?: AbortSignal) => AsyncGenerator<GenerationEvent>;
  isModalAction?: "guide" | "cards" | "exam";
  materialType?: "study_guide" | "flashcards" | "exam_paper";
}

const STUDIO_CATEGORIES: { name: StudioCategory; icon: React.ElementType }[] = [
  { name: "Notes & Reports", icon: FileText },
  { name: "Exam Preparation", icon: CheckSquare },
  { name: "Learning & Revision", icon: Layers },
];

const STUDIO_TOOLS: StudioToolDef[] = [
  {
    id: "guide-modal",
    name: "Interactive Report",
    shortName: "Report",
    category: "Notes & Reports",
    description: "Multi-chapter structured study report with table of contents saved to this workspace.",
    badge: "Saved",
    icon: BookMarked,
    isModalAction: "guide",
    materialType: "study_guide",
  },
  {
    id: "cards-modal",
    name: "Flashcards Deck",
    shortName: "Flashcards",
    category: "Learning & Revision",
    description: "Configurable active-recall flip cards with grading progress and AI explanations.",
    badge: "Saved",
    icon: Layers,
    isModalAction: "cards",
    materialType: "flashcards",
  },
  {
    id: "exam-modal",
    name: "Exam Simulator",
    shortName: "Exam",
    category: "Exam Preparation",
    description: "University exam paper with 5-mark and 10-mark questions and scoring criteria.",
    badge: "Saved",
    icon: FileQuestion,
    isModalAction: "exam",
    materialType: "exam_paper",
  },
  {
    id: "notes",
    name: "Comprehensive Notes",
    shortName: "Notes",
    category: "Notes & Reports",
    description: "Synthesizes selected sources into key concepts, formulas, and definitions.",
    badge: "Quick",
    icon: FileText,
    fn: generateNotes,
  },
  {
    id: "summary",
    name: "Executive Summary",
    shortName: "Summary",
    category: "Notes & Reports",
    description: "High-level overview of core themes and key academic conclusions.",
    badge: "Quick",
    icon: BookOpen,
    fn: generateSummary,
  },
  {
    id: "mcqs",
    name: "MCQ Quiz",
    shortName: "MCQ Quiz",
    category: "Exam Preparation",
    description: "Interactive multiple choice quiz with explanations and score tracking.",
    badge: "Interactive",
    icon: CheckSquare,
    fn: generateMcqs,
  },
  {
    id: "viva",
    name: "Viva Prep",
    shortName: "Viva",
    category: "Exam Preparation",
    description: "Oral exam simulator with professor questions and model responses.",
    badge: "Oral",
    icon: HelpCircle,
    fn: generateVivaQuestions,
  },
  {
    id: "5-mark",
    name: "5-Mark Answer",
    shortName: "5-Mark",
    category: "Exam Preparation",
    description: "Concise short-form exam response (150–200 words) with key terms.",
    badge: "Short",
    icon: Award,
    fn: generateFiveMarkAnswer,
  },
  {
    id: "10-mark",
    name: "10-Mark Answer",
    shortName: "10-Mark",
    category: "Exam Preparation",
    description: "In-depth essay response (400–500 words) with structured sections.",
    badge: "Essay",
    icon: Award,
    fn: generateTenMarkAnswer,
  },
  {
    id: "explain",
    name: "Explain Simply",
    shortName: "Explain",
    category: "Learning & Revision",
    description: "Breaks down complex topics using intuitive analogies and clear steps.",
    badge: "Intuitive",
    icon: Smile,
    fn: explainSimply,
  },
];

function parseStructuredMaterial<T>(material: StudyMaterialResponse): T | null {
  if (material.structured_content && typeof material.structured_content === "object") {
    return material.structured_content as T;
  }
  if (material.content) {
    try {
      return JSON.parse(material.content) as T;
    } catch {
      return null;
    }
  }
  return null;
}

export function StudyStudioPanel({
  notebookId,
  notebookTitle,
  sources,
  selectedSourceIds = [],
  isCollapsed = false,
  onToggleCollapse,
  onSourceClick,
}: StudyStudioPanelProps) {
  const toast = useToast();

  // Saved Materials State
  const [materials, setMaterials] = useState<StudyMaterialResponse[]>([]);
  const [loadingMaterials, setLoadingMaterials] = useState(true);
  const [materialsError, setMaterialsError] = useState<string | null>(null);
  const [activeMaterial, setActiveMaterial] = useState<StudyMaterialResponse | null>(null);
  const [readyMaterialIds, setReadyMaterialIds] = useState<string[]>([]);

  // Category Filter & Quick Tool Streaming State
  const [selectedCategory, setSelectedCategory] = useState<StudioCategory>("Notes & Reports");
  const [savedOutputFilter, setSavedOutputFilter] = useState<SavedOutputFilter>("all");
  const categoryButtonRefs = useRef(new Map<StudioCategory, HTMLButtonElement>());
  const modeHeadingRef = useRef<HTMLHeadingElement>(null);
  const [activeTool, setActiveTool] = useState<StudioToolDef | null>(null);
  const [pendingQuickTool, setPendingQuickTool] = useState<StudioToolDef | null>(null);
  const [lastQuickRun, setLastQuickRun] = useState<{
    payload: GenerationPayload;
    label: string;
  } | null>(null);
  const [isGeneratingTool, setIsGeneratingTool] = useState(false);
  const [toolOutput, setToolOutput] = useState<string>("");
  const [toolError, setToolError] = useState<string | null>(null);

  // Interactive MCQ / Viva state
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState<number[]>([]);
  const [vivaIdx, setVivaIdx] = useState(0);
  const [vivaRevealed, setVivaRevealed] = useState(false);

  // Flashcards Viewer state (preserved across embedded <-> expanded and panel collapse)
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [flashcardGrades, setFlashcardGrades] = useState<Record<number, CardGrade>>({});

  // Expanded Reader / Overlay State
  const [isExpanded, setIsExpanded] = useState(false);
  const [expandedAnswers, setExpandedAnswers] = useState<Record<number, boolean>>({});
  const abortRef = useRef<AbortController | null>(null);

  // Config & Delete Modals
  const [guideModalOpen, setGuideModalOpen] = useState(false);
  const [flashcardsModalOpen, setFlashcardsModalOpen] = useState(false);
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [materialToDelete, setMaterialToDelete] = useState<StudyMaterialResponse | null>(null);
  const [deletingMaterial, setDeletingMaterial] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const savedOutputRequestVersionRef = useRef(0);

  // Generation statuses for saved artifacts
  const [isGeneratingGuide, setIsGeneratingGuide] = useState(false);
  const [guideError, setGuideError] = useState<string | null>(null);
  const [isGeneratingCards, setIsGeneratingCards] = useState(false);
  const [cardsError, setCardsError] = useState<string | null>(null);
  const [isGeneratingExam, setIsGeneratingExam] = useState(false);
  const [examError, setExamError] = useState<string | null>(null);

  const fetchMaterials = useCallback(async () => {
    const requestVersion = (savedOutputRequestVersionRef.current = nextSavedOutputRequestVersion(
      savedOutputRequestVersionRef.current,
    ));
    setLoadingMaterials(true);
    setMaterialsError(null);
    try {
      const data = await listNotebookStudyMaterials(notebookId);
      if (isCurrentSavedOutputRequest(requestVersion, savedOutputRequestVersionRef.current)) {
        setMaterials(data);
      }
    } catch (err: unknown) {
      if (isCurrentSavedOutputRequest(requestVersion, savedOutputRequestVersionRef.current)) {
        const msg = err instanceof Error ? err.message : "Failed to load study materials.";
        setMaterialsError(msg);
      }
    } finally {
      if (isCurrentSavedOutputRequest(requestVersion, savedOutputRequestVersionRef.current)) {
        setLoadingMaterials(false);
      }
    }
  }, [notebookId]);

  useEffect(() => {
    fetchMaterials();
  }, [fetchMaterials]);

  // Reset flashcard viewer progress only when switching to a different saved material
  useEffect(() => {
    setCardIndex(0);
    setIsFlipped(false);
    setFlashcardGrades({});
    setExpandedAnswers({});
  }, [activeMaterial?.id]);

  const executeQuickTool = async (
    tool: StudioToolDef,
    payload: GenerationPayload,
    groundingLabel: string,
  ) => {
    if (!tool.fn) return;

    abortRef.current?.abort();
    setPendingQuickTool(null);
    setLastQuickRun({ payload, label: groundingLabel });
    setActiveMaterial(null);
    setActiveTool(tool);
    setIsExpanded(false);
    setIsGeneratingTool(true);
    setToolOutput("");
    setToolError(null);
    setQuizIdx(0);
    setQuizAnswers([]);
    setVivaIdx(0);
    setVivaRevealed(false);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      let accumulated = "";

      for await (const event of tool.fn(payload, controller.signal)) {
        if (event.type === "delta" && event.text) {
          accumulated += event.text;
          setToolOutput(accumulated);
        } else if (event.type === "error") {
          setToolError(event.message || "Generation encountered an issue.");
          break;
        }
      }
    } catch (err: unknown) {
      if (!(err instanceof Error && err.name === "AbortError")) {
        setToolError(err instanceof Error ? err.message : "Failed to generate resource.");
      }
    } finally {
      setIsGeneratingTool(false);
      abortRef.current = null;
    }
  };

  const runStudioTool = (tool: StudioToolDef) => {
    if (tool.isModalAction === "guide") {
      setGuideError(null);
      setGuideModalOpen(true);
      return;
    }
    if (tool.isModalAction === "cards") {
      setCardsError(null);
      setFlashcardsModalOpen(true);
      return;
    }
    if (tool.isModalAction === "exam") {
      setExamError(null);
      setExamModalOpen(true);
      return;
    }

    if (!tool.fn) return;
    setPendingQuickTool(tool);
  };

  const rerunActiveQuickTool = () => {
    if (!activeTool) return;
    if (lastQuickRun) {
      void executeQuickTool(activeTool, lastQuickRun.payload, lastQuickRun.label);
      return;
    }
    setPendingQuickTool(activeTool);
  };

  const handleAbortTool = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      setIsGeneratingTool(false);
    }
  };

  // Saved Artifact Generators: complete WITHOUT auto-opening the output!
  const recordGeneratedMaterial = (generated: StudyMaterialResponse) => {
    // Invalidate any older list response so it cannot replace this committed output.
    savedOutputRequestVersionRef.current = nextSavedOutputRequestVersion(savedOutputRequestVersionRef.current);
    setMaterialsError(null);
    setLoadingMaterials(false);
    setMaterials((prev) => mergeSavedMaterial(prev, generated));
    setReadyMaterialIds((prev) => [generated.id, ...prev.filter((id) => id !== generated.id)]);
  };

  const handleGenerateGuide = async (payload: { title?: string; focus_topics?: string[] }) => {
    if (isGeneratingGuide) return;
    setIsGeneratingGuide(true);
    setGuideError(null);
    try {
      const generated = await generateStudyGuide(notebookId, payload);
      recordGeneratedMaterial(generated);
      setGuideModalOpen(false);
      toast.success("Study Report Ready", `"${generated.title}" is available in Saved Outputs.`);
    } catch (err: unknown) {
      setGuideError(err instanceof Error ? err.message : "Failed to generate study guide.");
    } finally {
      setIsGeneratingGuide(false);
    }
  };

  const handleGenerateFlashcards = async (payload: FlashcardsConfigSubmitPayload) => {
    if (isGeneratingCards) return;
    setIsGeneratingCards(true);
    setCardsError(null);
    try {
      const generated = await generateNotebookFlashcards(notebookId, {
        title: payload.title,
        num_cards: payload.num_cards,
        difficulty: payload.difficulty,
      });
      recordGeneratedMaterial(generated);
      setFlashcardsModalOpen(false);
      toast.success("Flashcards Ready", `"${generated.title}" is available in Saved Outputs.`);
    } catch (err: unknown) {
      setCardsError(err instanceof Error ? err.message : "Failed to generate flashcards.");
    } finally {
      setIsGeneratingCards(false);
    }
  };

  const handleGenerateExam = async (payload: {
    title?: string;
    total_marks: number;
    question_types: string[];
    difficulty: "Easy" | "Medium" | "Hard" | "Mixed";
    include_answer_key: boolean;
  }) => {
    if (isGeneratingExam) return;
    setIsGeneratingExam(true);
    setExamError(null);
    try {
      const generated = await generateExamPaper(notebookId, payload);
      recordGeneratedMaterial(generated);
      setExamModalOpen(false);
      toast.success("Exam Paper Ready", `"${generated.title}" is available in Saved Outputs.`);
    } catch (err: unknown) {
      setExamError(err instanceof Error ? err.message : "Failed to generate exam paper.");
    } finally {
      setIsGeneratingExam(false);
    }
  };

  const handleOpenMaterial = (mat: StudyMaterialResponse) => {
    setActiveTool(null);
    setActiveMaterial(mat);
    setIsExpanded(false);
    setReadyMaterialIds((prev) => prev.filter((id) => id !== mat.id));
  };

  const handleSelectCategory = (category: StudioCategory) => {
    setSelectedCategory(category);
  };

  const handleCategoryKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, category: StudioCategory) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      modeHeadingRef.current?.focus();
      return;
    }
    const currentIndex = STUDIO_CATEGORIES.findIndex((item) => item.name === category);
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % STUDIO_CATEGORIES.length;
    if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + STUDIO_CATEGORIES.length) % STUDIO_CATEGORIES.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = STUDIO_CATEGORIES.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextCategory = STUDIO_CATEGORIES[nextIndex].name;
    setSelectedCategory(nextCategory);
    categoryButtonRefs.current.get(nextCategory)?.focus();
  };

  const handleCategoryPanelKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    categoryButtonRefs.current.get(selectedCategory)?.focus();
  };

  const handleCollapsedToolClick = (tool: StudioToolDef) => {
    setSelectedCategory(tool.category);
    onToggleCollapse?.();
    const savedMaterial = findLatestMaterialForType(materials, tool.materialType);
    if (savedMaterial) {
      handleOpenMaterial(savedMaterial);
      return;
    }
    runStudioTool(tool);
  };

  const handleDeleteConfirm = async () => {
    if (!materialToDelete) return;
    setDeletingMaterial(true);
    setDeleteError(null);
    try {
      await deleteStudyMaterial(materialToDelete.id);
      setMaterials((prev) => prev.filter((m) => m.id !== materialToDelete.id));
      setReadyMaterialIds((prev) => prev.filter((id) => id !== materialToDelete.id));
      if (activeMaterial?.id === materialToDelete.id) {
        setActiveMaterial(null);
        setIsExpanded(false);
      }
      setDeleteModalOpen(false);
      setMaterialToDelete(null);
      toast.success("Deleted", "Study output removed from workspace.");
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete study material.");
    } finally {
      setDeletingMaterial(false);
    }
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "Recently";
    }
  };

  // Parsed structured outputs
  const mcqData = toolOutput && activeTool?.id === "mcqs" ? parseMCQResponse(toolOutput) : null;
  const vivaData = toolOutput && activeTool?.id === "viva" ? parseVivaResponse(toolOutput) : null;
  const isStreamingReportTool =
    activeTool !== null && activeTool.id !== "mcqs" && activeTool.id !== "viva";

  const filteredTools = STUDIO_TOOLS.filter((tool) => tool.category === selectedCategory);
  const outputTypes = Array.from(new Set(materials.map((material) => material.material_type)));
  const visibleMaterials = savedOutputFilter === "all"
    ? materials
    : materials.filter((material) => material.material_type === savedOutputFilter);
  const outputTypeLabel = (type: string) => {
    if (type === "study_guide") return "Interactive Report";
    if (type === "flashcards") return "Flashcards Deck";
    if (type === "exam_paper") return "Exam Simulator";
    return type.replace(/_/g, " ").replace(/\b\w/g, (letter: string) => letter.toUpperCase());
  };

  const anyArtifactGenerating = isGeneratingGuide || isGeneratingCards || isGeneratingExam || isGeneratingTool;

  const hasSavedType = (type?: "study_guide" | "flashcards" | "exam_paper") =>
    type ? materials.some((m) => m.material_type === type) : false;

  const hasReadyType = (type?: "study_guide" | "flashcards" | "exam_paper") =>
    type ? materials.some((m) => m.material_type === type && readyMaterialIds.includes(m.id)) : false;

  const sharedModals = (
    <>
      <StudyGuideConfigModal
        open={guideModalOpen}
        onOpenChange={setGuideModalOpen}
        notebookTitle={notebookTitle}
        sources={sources}
        isGenerating={isGeneratingGuide}
        error={guideError}
        onGenerate={handleGenerateGuide}
      />

      <FlashcardsConfigModal
        open={flashcardsModalOpen}
        onOpenChange={setFlashcardsModalOpen}
        notebookTitle={notebookTitle}
        sources={sources}
        initialSelectedSourceIds={selectedSourceIds}
        isGenerating={isGeneratingCards}
        error={cardsError}
        onGenerate={handleGenerateFlashcards}
      />

      <QuickGenerationConfigModal
        open={Boolean(pendingQuickTool)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setPendingQuickTool(null);
        }}
        tool={pendingQuickTool}
        notebookId={notebookId}
        notebookTitle={notebookTitle}
        sources={sources}
        initialSelectedSourceIds={selectedSourceIds}
        onConfirm={(payload, label) => {
          if (pendingQuickTool) {
            void executeQuickTool(pendingQuickTool, payload, label);
          }
        }}
      />

      <ExamConfigModal
        open={examModalOpen}
        onOpenChange={setExamModalOpen}
        notebookTitle={notebookTitle}
        sources={sources}
        isGenerating={isGeneratingExam}
        error={examError}
        onGenerate={handleGenerateExam}
      />

      <Dialog
        open={deleteModalOpen}
        onOpenChange={setDeleteModalOpen}
        title="Delete Study Output"
        description="Permanently remove this generated material from your workspace."
      >
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Are you sure you want to delete{" "}
            <strong className="text-foreground font-bold">{materialToDelete?.title}</strong>? This action cannot be undone.
          </p>

          {deleteError && <p className="text-xs text-destructive font-medium">{deleteError}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDeleteModalOpen(false)}
              disabled={deletingMaterial}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteConfirm}
              isLoading={deletingMaterial}
            >
              Delete Output
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );

  /* ─── Collapsed Vertical Studio Rail ─────────────────────────────────────── */
  if (isCollapsed) {
    return (
      <div
        aria-label="Collapsed Study Studio rail"
        className="w-14 shrink-0 flex flex-col items-center py-3 gap-2 glass-panel-subtle h-full"
      >
        {onToggleCollapse && (
          <Tooltip content="Expand Study Studio" placement="left">
            <IconButton
              aria-label="Expand Study Studio"
              variant="ghost"
              size="default"
              onClick={onToggleCollapse}
              className="text-muted-foreground hover:text-foreground"
            >
              <PanelRightOpen className="w-4 h-4" />
            </IconButton>
          </Tooltip>
        )}

        <div className="w-6 h-px bg-border/60 my-0.5" />

        <div className="flex-1 overflow-y-auto overflow-x-hidden flex flex-col items-center gap-1.5 py-1 w-full">
          {STUDIO_TOOLS.map((tool) => {
            const Icon = tool.icon;
            const hasSaved = hasSavedType(tool.materialType);
            const hasFresh = hasReadyType(tool.materialType);
            const isActiveStream = activeTool?.id === tool.id && (Boolean(toolOutput) || isGeneratingTool);

            return (
              <Tooltip
                key={tool.id}
                content={
                  hasFresh
                    ? `${tool.name} (New output ready)`
                    : hasSaved
                    ? `${tool.name} (Saved outputs available)`
                    : tool.name
                }
                placement="left"
              >
                <button
                  type="button"
                  aria-label={tool.name}
                  onClick={() => handleCollapsedToolClick(tool)}
                  className={cn(
                    "relative w-9 h-9 rounded-xl border flex items-center justify-center transition-all cursor-pointer shrink-0",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    hasFresh || isActiveStream
                      ? "border-primary/60 bg-primary/15 text-primary"
                      : "border-border/60 bg-card/50 text-muted-foreground hover:text-foreground hover:border-primary/40",
                  )}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  {(hasSaved || isActiveStream) && (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-background",
                        hasFresh || isActiveStream ? "bg-[#C6F432]" : "bg-emerald-500",
                      )}
                    />
                  )}
                </button>
              </Tooltip>
            );
          })}
        </div>

        {sharedModals}
      </div>
    );
  }

  /* ─── Mode: Saved Study Guide in InteractiveReportViewer ───────────────────── */
  if (!activeTool && activeMaterial?.material_type === "study_guide") {
    return (
      <div className="flex flex-col h-full min-h-0 overflow-hidden bg-card/20">
        <InteractiveReportViewer
          title={activeMaterial.title}
          subtitle={formatDate(activeMaterial.created_at)}
          breadcrumbLabel="Interactive Report"
          content={activeMaterial.content || ""}
          sourceReferences={activeMaterial.source_references}
          truncated={Boolean(activeMaterial.configuration?.truncated)}
          isExpanded={isExpanded}
          onToggleExpand={() => setIsExpanded((prev) => !prev)}
          onClose={() => {
            setIsExpanded(false);
            setActiveMaterial(null);
          }}
          onSourceClick={onSourceClick}
          onDelete={() => {
            setMaterialToDelete(activeMaterial);
            setDeleteError(null);
            setDeleteModalOpen(true);
          }}
        />
        {sharedModals}
      </div>
    );
  }

  /* ─── Mode: Saved Flashcards Deck in FlashcardsViewer ──────────────────────── */
  if (!activeTool && activeMaterial?.material_type === "flashcards") {
    const parsed = parseStructuredMaterial<FlashcardsContent>(activeMaterial);
    const cards = parsed?.flashcards || [];

    return (
      <div className="flex flex-col h-full min-h-0 overflow-hidden bg-card/20">
        <FlashcardsViewer
          title={activeMaterial.title}
          cards={cards}
          sourceReferences={activeMaterial.source_references}
          isExpanded={isExpanded}
          onToggleExpand={() => setIsExpanded((prev) => !prev)}
          onClose={() => {
            setIsExpanded(false);
            setActiveMaterial(null);
          }}
          onSourceClick={onSourceClick}
          onDelete={() => {
            setMaterialToDelete(activeMaterial);
            setDeleteError(null);
            setDeleteModalOpen(true);
          }}
          cardIndex={cardIndex}
          onCardIndexChange={setCardIndex}
          isFlipped={isFlipped}
          onFlippedChange={setIsFlipped}
          grades={flashcardGrades}
          onGradeChange={(idx, grade) =>
            setFlashcardGrades((prev) => {
              const next = { ...prev };
              if (grade === undefined) {
                delete next[idx];
              } else {
                next[idx] = grade;
              }
              return next;
            })
          }
          onResetGrades={() => setFlashcardGrades({})}
        />
        {sharedModals}
      </div>
    );
  }

  /* ─── Mode: Streamed Markdown Tool in InteractiveReportViewer ──────────────── */
  if (isStreamingReportTool && activeTool) {
    return (
      <div className="flex flex-col h-full min-h-0 overflow-hidden bg-card/20">
        <div className="px-3.5 py-2 border-b border-border/60 glass-panel-subtle flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            {onToggleCollapse && (
              <Tooltip content="Collapse Study Studio" placement="bottom">
                <IconButton
                  aria-label="Collapse Study Studio"
                  variant="ghost"
                  size="sm"
                  onClick={onToggleCollapse}
                  className="hidden lg:inline-flex"
                >
                  <PanelRightClose className="w-4 h-4" />
                </IconButton>
              </Tooltip>
            )}
            <span className="text-[11px] font-bold text-foreground truncate">
              {isGeneratingTool ? `Generating ${activeTool.name}...` : activeTool.name}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isGeneratingTool ? (
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={handleAbortTool}
                className="text-destructive border-destructive/40 hover:bg-destructive/10"
              >
                Stop
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={rerunActiveQuickTool}
                className="gap-1"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Rerun</span>
              </Button>
            )}
          </div>
        </div>

        {toolError && (
          <div className="p-3 bg-destructive/10 border-b border-destructive/25 text-destructive text-xs flex items-center justify-between gap-2 shrink-0">
            <span>{toolError}</span>
            <Button variant="outline" size="xs" onClick={rerunActiveQuickTool}>
              Retry
            </Button>
          </div>
        )}

        {isGeneratingTool && !toolOutput ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <p className="text-xs font-bold text-foreground">
              Generating {activeTool.name}...
            </p>
            <p className="text-[11px] text-muted-foreground">
              Analyzing selected source context.
            </p>
          </div>
        ) : (
          <InteractiveReportViewer
            title={activeTool.name}
            subtitle={lastQuickRun?.label || "General academic generation"}
            breadcrumbLabel={activeTool.category}
            content={toolOutput}
            isExpanded={isExpanded}
            onToggleExpand={() => setIsExpanded((prev) => !prev)}
            onClose={() => {
              handleAbortTool();
              setIsExpanded(false);
              setActiveTool(null);
            }}
          />
        )}

        {sharedModals}
      </div>
    );
  }

  /* ─── Standard Studio Rail Shell (Directory / MCQ / Viva / Exam Viewer) ────── */
  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden bg-card/20">
      {/* ─── Studio Header: Collapse button strictly at TOP LEFT ─── */}
      <div className="p-3 border-b border-border/60 shrink-0 flex items-center justify-between gap-2 glass-panel-subtle backdrop-blur-md">
        <div className="flex items-center gap-2 min-w-0">
          {onToggleCollapse && (
            <Tooltip content="Collapse Study Studio" placement="bottom">
              <IconButton
                aria-label="Collapse Study Studio"
                variant="ghost"
                size="sm"
                onClick={onToggleCollapse}
                className="hidden lg:inline-flex text-muted-foreground hover:text-foreground shrink-0"
              >
                <PanelRightClose className="w-4 h-4" />
              </IconButton>
            </Tooltip>
          )}

          <span className="p-1 rounded-md bg-primary/10 text-primary shrink-0">
            <GraduationCap className="w-4 h-4 text-primary" />
          </span>

          <div className="min-w-0">
            <h2 className="text-xs font-bold text-foreground uppercase tracking-wider truncate">
              {activeMaterial
                ? activeMaterial.title
                : activeTool
                ? activeTool.name
                : "Study Studio"}
            </h2>
            <p className="text-[10px] text-muted-foreground truncate">
              {activeMaterial
                ? `${activeMaterial.material_type.replace("_", " ")} • ${formatDate(activeMaterial.created_at)}`
                : activeTool
                ? activeTool.description
                : `Learning workspace • ${notebookTitle}`}
            </p>
          </div>
        </div>

        {/* Right Header Controls (No collapse button here!) */}
        <div className="flex items-center gap-1 shrink-0">
          {(activeMaterial || activeTool) ? (
            <>
              <Tooltip content={isExpanded ? "Collapse viewer" : "Expand reader"} placement="bottom">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsExpanded((prev) => !prev)}
                  className="h-7 w-7"
                  aria-label={isExpanded ? "Collapse viewer" : "Expand viewer"}
                >
                  {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </Button>
              </Tooltip>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => {
                  handleAbortTool();
                  setIsExpanded(false);
                  setActiveMaterial(null);
                  setActiveTool(null);
                }}
                className="h-7 px-2 text-[11px] font-semibold gap-1"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Studio</span>
              </Button>
            </>
          ) : (
            <Tooltip content="Refresh saved outputs" placement="bottom">
              <IconButton
                aria-label="Refresh saved outputs"
                variant="ghost"
                size="sm"
                onClick={fetchMaterials}
                disabled={loadingMaterials}
                className="text-muted-foreground hover:text-foreground"
              >
                <RefreshCw className={cn("w-3.5 h-3.5", loadingMaterials && "animate-spin")} />
              </IconButton>
            </Tooltip>
          )}
        </div>
      </div>

      {/* ─── Main Scrollable Body ──────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden min-h-0 p-3.5 space-y-4 custom-scroll">
        {/* Active MCQ / Viva Interactive Runner */}
        {activeTool && (activeTool.id === "mcqs" || activeTool.id === "viva") && (
          <div className="space-y-4">
            <div className="p-3 rounded-xl glass-card flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <activeTool.icon className="w-4 h-4 text-primary shrink-0" />
                <span className="text-xs font-bold text-foreground truncate">{activeTool.name}</span>
              </div>
              {isGeneratingTool ? (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={handleAbortTool}
                  className="text-destructive border-destructive/40"
                >
                  Stop
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={rerunActiveQuickTool}
                  className="gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Rerun</span>
                </Button>
              )}
            </div>

            {toolError && (
              <div className="p-3 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-xs flex items-center justify-between">
                <span>{toolError}</span>
                <Button variant="outline" size="xs" onClick={rerunActiveQuickTool}>
                  Retry
                </Button>
              </div>
            )}

            {isGeneratingTool && !toolOutput && (
              <div className="p-8 text-center text-muted-foreground space-y-2 rounded-2xl border border-dashed border-border/80 bg-card/30">
                <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />
                <p className="text-xs font-semibold text-foreground">
                  Generating {activeTool.name}...
                </p>
              </div>
            )}

            {mcqData && (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs font-bold text-muted-foreground border-b border-border/40 pb-2">
                  <span>Question {quizIdx + 1} of {mcqData.questions.length}</span>
                  <Badge variant="outline" className="text-[10px]">
                    Score: {quizAnswers.filter((ans, i) => ans === mcqData.questions[i].correctAnswer).length} / {quizAnswers.length}
                  </Badge>
                </div>

                <div className="p-4 rounded-xl border border-border/80 bg-card/60 space-y-3">
                  <p className="text-xs font-bold text-foreground leading-relaxed">
                    {mcqData.questions[quizIdx].question}
                  </p>

                  <div className="space-y-2 pt-1">
                    {mcqData.questions[quizIdx].options.map((opt, optIdx) => {
                      const isSelected = quizAnswers[quizIdx] === optIdx;
                      const hasAnswered = quizAnswers[quizIdx] !== undefined;
                      const isCorrect = optIdx === mcqData.questions[quizIdx].correctAnswer;

                      let btnStyle = "border-border/80 bg-card hover:bg-muted/60 text-foreground";
                      if (hasAnswered) {
                        if (isCorrect) {
                          btnStyle = "border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold";
                        } else if (isSelected) {
                          btnStyle = "border-destructive/50 bg-destructive/10 text-destructive font-bold";
                        }
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={hasAnswered}
                          onClick={() => {
                            const nextAnswers = [...quizAnswers];
                            nextAnswers[quizIdx] = optIdx;
                            setQuizAnswers(nextAnswers);
                          }}
                          className={`w-full p-2.5 rounded-lg border text-xs text-left transition-colors flex items-center justify-between cursor-pointer ${btnStyle}`}
                        >
                          <span>{opt}</span>
                          {hasAnswered && isCorrect && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  {quizAnswers[quizIdx] !== undefined && mcqData.questions[quizIdx].explanation && (
                    <div className="p-2.5 rounded-lg bg-muted/40 border border-border/60 text-[11px] text-muted-foreground leading-relaxed">
                      <span className="font-bold text-foreground block mb-0.5">Explanation:</span>
                      {mcqData.questions[quizIdx].explanation}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-border/40">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={quizIdx === 0}
                      onClick={() => setQuizIdx((p) => p - 1)}
                      className="h-7 text-xs font-semibold"
                    >
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={quizIdx + 1 >= mcqData.questions.length}
                      onClick={() => setQuizIdx((p) => p + 1)}
                      className="h-7 text-xs font-semibold"
                    >
                      Next Question
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {vivaData && (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs font-bold text-muted-foreground border-b border-border/40 pb-2">
                  <span>Viva Question {vivaIdx + 1} of {vivaData.questions.length}</span>
                  <Badge variant="outline" className="text-[10px] uppercase">
                    {vivaData.questions[vivaIdx].difficulty || "Medium"}
                  </Badge>
                </div>

                <div className="p-4 rounded-xl border border-border/80 bg-card/60 space-y-3">
                  <p className="text-xs font-bold text-foreground leading-relaxed">
                    {vivaData.questions[vivaIdx].question}
                  </p>

                  {vivaRevealed ? (
                    <div className="p-3 rounded-lg border border-primary/30 bg-primary/5 space-y-1.5">
                      <span className="text-[10px] font-bold text-primary uppercase tracking-wider block">
                        Expected Answer &amp; Key Points:
                      </span>
                      <p className="text-xs text-foreground leading-relaxed">
                        {vivaData.questions[vivaIdx].expectedAnswer}
                      </p>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setVivaRevealed(true)}
                      className="h-8 text-xs font-bold text-primary border-primary/40 hover:bg-primary/10 gap-1.5"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>Reveal Answer</span>
                    </Button>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-border/40">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={vivaIdx === 0}
                      onClick={() => {
                        setVivaIdx((p) => p - 1);
                        setVivaRevealed(false);
                      }}
                      className="h-7 text-xs font-semibold"
                    >
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={vivaIdx + 1 >= vivaData.questions.length}
                      onClick={() => {
                        setVivaIdx((p) => p + 1);
                        setVivaRevealed(false);
                      }}
                      className="h-7 text-xs font-semibold"
                    >
                      Next Question
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Active Exam Paper Viewer */}
        {!activeTool && activeMaterial?.material_type === "exam_paper" && (() => {
          const parsed: ExamPaperContent = parseStructuredMaterial<ExamPaperContent>(activeMaterial) || {
            title: activeMaterial.title,
            total_marks: 0,
            instructions: [],
            questions: [],
          };
          const questions = parsed.questions || [];

          return (
            <div className="space-y-3">
              <div className="p-3 rounded-xl border border-border/80 bg-card/60 space-y-2 text-xs">
                <div className="flex justify-between items-center gap-2 font-bold text-foreground">
                  <span className="truncate">{parsed.title}</span>
                  <Badge variant="lime" className="text-[10px] shrink-0">
                    {parsed.total_marks} Marks
                  </Badge>
                </div>
                {activeMaterial.source_references && activeMaterial.source_references.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {activeMaterial.source_references.map((src) => (
                      <button
                        key={src.source_id}
                        type="button"
                        onClick={() => onSourceClick?.(src.source_id)}
                        className="text-[10px] px-2 py-0.5 rounded bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground border border-border/40 truncate max-w-[180px]"
                      >
                        {src.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                {questions.map((q) => {
                  const ansOpen = Boolean(expandedAnswers[q.question_number]);
                  return (
                    <div
                      key={q.question_number}
                      className="p-3 rounded-xl border border-border/80 bg-card/60 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-primary">Q{q.question_number}</span>
                        <Badge variant="outline" className="text-[9px]">
                          {q.marks} Marks
                        </Badge>
                      </div>
                      <p className="text-foreground font-medium leading-relaxed">{q.question_text}</p>

                      {q.model_answer && (
                        <div className="pt-2 border-t border-border/40">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedAnswers((p) => ({
                                ...p,
                                [q.question_number]: !ansOpen,
                              }))
                            }
                            aria-expanded={ansOpen}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-primary hover:underline cursor-pointer"
                          >
                            {ansOpen ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            <span>{ansOpen ? "Hide Solution" : "Show Solution"}</span>
                          </button>

                          {ansOpen && (
                            <div className="mt-2 p-2.5 rounded-lg bg-muted/40 text-[11px] text-muted-foreground leading-relaxed whitespace-pre-wrap">
                              {q.model_answer}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-border/60 flex justify-between items-center">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setActiveMaterial(null)}
                  className="h-7 text-xs font-semibold"
                >
                  Back to Studio
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    setMaterialToDelete(activeMaterial);
                    setDeleteError(null);
                    setDeleteModalOpen(true);
                  }}
                  className="h-7 text-xs font-semibold"
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1" />
                  Delete
                </Button>
              </div>
            </div>
          );
        })()}

        {/* Study workspace and saved output library */}
        {!activeTool && !activeMaterial && (
          <div className="space-y-3 min-w-0">
            <div className="flex items-center gap-1 overflow-x-auto pb-1" role="tablist" aria-label="Study tool categories">
              {STUDIO_CATEGORIES.map(({ name, icon: Icon }) => {
                const selected = selectedCategory === name;
                return (
                  <button
                    key={name}
                    type="button"
                    role="tab"
                    id={`studio-tab-${STUDIO_CATEGORIES.findIndex((category) => category.name === name)}`}
                    aria-selected={selected}
                    aria-controls="studio-category-panel"
                    tabIndex={selected ? 0 : -1}
                    aria-label={name}
                    ref={(element) => {
                      if (element) categoryButtonRefs.current.set(name, element);
                      else categoryButtonRefs.current.delete(name);
                    }}
                    onClick={() => handleSelectCategory(name)}
                    onKeyDown={(event) => handleCategoryKeyDown(event, name)}
                    className={cn(
                      "inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-[10px] font-semibold whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                      selected ? "bg-primary/15 text-primary border border-primary/30" : "text-muted-foreground hover:text-foreground hover:bg-muted/60 border border-transparent",
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    {name}
                  </button>
                );
              })}
            </div>

            {/* Genuine Generation Status Banner */}
            {anyArtifactGenerating && (
              <div
                role="status"
                aria-live="polite"
                className="p-2.5 rounded-xl border border-primary/40 bg-primary/10 text-xs flex items-center gap-2 text-foreground"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin text-primary shrink-0" />
                <span className="font-medium truncate">
                  {isGeneratingGuide
                    ? "Generating interactive study report..."
                    : isGeneratingCards
                    ? "Generating flashcards deck..."
                    : isGeneratingExam
                    ? "Generating exam paper..."
                    : "Generating study output..."}
                </span>
              </div>
            )}

            <section id="studio-category-panel" onKeyDown={handleCategoryPanelKeyDown} role="tabpanel" aria-labelledby={`studio-tab-${STUDIO_CATEGORIES.findIndex(({ name }) => name === selectedCategory)}`} className="space-y-2 min-w-0">
              <div className="flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <h3 ref={modeHeadingRef} tabIndex={-1} className="text-xs font-bold text-foreground">
                    {selectedCategory}
                  </h3>
                  <p className="text-[10px] text-muted-foreground mt-0.5">Choose a tool to create a study resource for {notebookTitle}.</p>
                </div>
                <span className="text-[10px] text-muted-foreground shrink-0">{filteredTools.length} tools</span>
              </div>
              <div className="space-y-1.5">
                  {filteredTools.map((tool) => {
                    const Icon = tool.icon;
                    const hasReady = hasReadyType(tool.materialType);
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => runStudioTool(tool)}
                        aria-label={tool.name}
                        className="w-full min-w-0 p-2.5 rounded-xl border border-border/70 bg-card/50 hover:bg-card hover:border-primary/40 text-left flex items-center gap-2.5 cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
                      >
                        <span className="p-1.5 rounded-lg bg-primary/10 text-primary shrink-0 relative">
                          <Icon className="w-4 h-4" aria-hidden="true" />
                          {hasReady && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#C6F432]" aria-hidden="true" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[11px] leading-tight font-bold text-foreground">{tool.name}</span>
                          <span className="block mt-0.5 text-[10px] leading-snug text-muted-foreground line-clamp-2">{tool.description}</span>
                        </span>
                        <Badge variant="outline" className="text-[9px] uppercase px-1.5 py-0 shrink-0">{tool.badge}</Badge>
                        <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                      </button>
                    );
                  })}
              </div>
            </section>

            <section className="space-y-2 pt-3 border-t border-border/60" aria-labelledby="saved-outputs-heading">
                <div className="flex items-center justify-between gap-2">
                  <h3
                    id="saved-outputs-heading"
                    className="text-[11px] font-bold text-foreground"
                  >
                    Saved Outputs <span className="text-muted-foreground font-medium">({materials.length})</span>
                  </h3>
                </div>

                {!loadingMaterials && !materialsError && materials.length > 0 && (
                  <div className="flex gap-1 overflow-x-auto pb-1" aria-label="Filter saved outputs by type">
                    <button type="button" aria-pressed={savedOutputFilter === "all"} onClick={() => setSavedOutputFilter("all")} className={cn("px-2 py-1 rounded-full border text-[9px] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary", savedOutputFilter === "all" ? "border-primary/40 bg-primary/10 text-primary" : "border-border/60 text-muted-foreground hover:text-foreground")}>All</button>
                    {outputTypes.map((type) => (
                      <button key={type} type="button" aria-pressed={savedOutputFilter === type} onClick={() => setSavedOutputFilter(type)} className={cn("px-2 py-1 rounded-full border text-[9px] whitespace-nowrap capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary", savedOutputFilter === type ? "border-primary/40 bg-primary/10 text-primary" : "border-border/60 text-muted-foreground hover:text-foreground")}>{outputTypeLabel(type)}</button>
                    ))}
                  </div>
                )}

                {loadingMaterials && (
                  <div className="p-4 text-center text-muted-foreground space-y-2">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto text-primary" />
                    <p className="text-[11px]">Loading saved study outputs...</p>
                  </div>
                )}

                {materialsError && (
                  <div className="p-3 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-xs flex items-center justify-between gap-2">
                    <span className="truncate">{materialsError}</span>
                    <Button variant="outline" size="xs" onClick={fetchMaterials}>
                      Retry
                    </Button>
                  </div>
                )}

                {!loadingMaterials && !materialsError && materials.length === 0 && (
                  <div className="p-5 text-center rounded-xl border border-dashed border-border/80 bg-card/30 space-y-1.5">
                    <GraduationCap className="w-6 h-6 mx-auto text-muted-foreground/60" />
                    <p className="text-xs font-bold text-foreground">No saved outputs yet</p>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Generate an Interactive Report, Flashcards Deck, or Exam Paper above. Completed outputs appear here ready to open.
                    </p>
                  </div>
                )}

                {!loadingMaterials && !materialsError && materials.length > 0 && (
                  <div className="space-y-2">
                    {visibleMaterials.map((mat) => {
                      const isGuide = mat.material_type === "study_guide";
                      const isCards = mat.material_type === "flashcards";
                      const isNewlyReady = readyMaterialIds.includes(mat.id);
                      const typeLabel = outputTypeLabel(mat.material_type);

                      return (
                        <div
                          key={mat.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => handleOpenMaterial(mat)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleOpenMaterial(mat);
                            }
                          }}
                          className={cn(
                            "p-3 rounded-xl border bg-card/60 hover:bg-card cursor-pointer transition-all duration-150 flex items-center justify-between gap-2 group shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                            isNewlyReady
                              ? "border-primary/60 bg-primary/[0.06]"
                              : "border-border/70 hover:border-primary/50",
                          )}
                        >
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <div className="p-1.5 rounded-lg bg-primary/10 text-primary shrink-0 mt-0.5">
                              {isGuide ? (
                                <BookMarked className="w-4 h-4" />
                              ) : isCards ? (
                                <Layers className="w-4 h-4" />
                              ) : (
                                <FileQuestion className="w-4 h-4" />
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[9px] font-bold uppercase tracking-wider text-primary">
                                  {typeLabel}
                                </span>
                                {isNewlyReady && (
                                  <Badge variant="lime" className="text-[9px] px-1.5 py-0 gap-0.5">
                                    <CheckCircle2 className="w-2.5 h-2.5" />
                                    Ready
                                  </Badge>
                                )}
                                {mat.generation_status && mat.generation_status !== "completed" && (
                                  <Badge variant="outline" className="text-[9px] px-1.5 py-0">
                                    {mat.generation_status}
                                  </Badge>
                                )}
                              </div>

                              <span className="text-xs font-bold text-foreground truncate block group-hover:text-primary transition-colors mt-0.5">
                                {mat.title}
                              </span>

                              <span className="text-[10px] text-muted-foreground block mt-0.5">
                                  {mat.source_references?.length
                                    ? mat.source_references.map((source) => source.title).filter(Boolean).join(", ")
                                    : "No source context"}
                                  {" • "}{formatDate(mat.created_at)}
                              </span>
                            </div>
                          </div>

                          <div
                            className="flex items-center gap-0.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Tooltip content="Output actions" placement="left">
                              <div className="inline-flex">
                                <DropdownMenu
                                  placement="bottom-right"
                                  items={[
                                    {
                                      id: "open",
                                      label: "Open output",
                                      icon: <ChevronRight className="w-3.5 h-3.5" />,
                                      onClick: () => handleOpenMaterial(mat),
                                    },
                                    "separator",
                                    {
                                      id: "delete",
                                      label: "Delete",
                                      icon: <Trash2 className="w-3.5 h-3.5 text-destructive" />,
                                      destructive: true,
                                      onClick: () => {
                                        setMaterialToDelete(mat);
                                        setDeleteError(null);
                                        setDeleteModalOpen(true);
                                      },
                                    },
                                  ]}
                                  trigger={
                                    <span
                                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted/70 hover:text-foreground transition-colors"
                                      aria-label={`Actions for ${mat.title}`}
                                    >
                                      <MoreVertical className="w-3.5 h-3.5" />
                                    </span>
                                  }
                                />
                              </div>
                            </Tooltip>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {!loadingMaterials && !materialsError && materials.length > 0 && visibleMaterials.length === 0 && (
                  <p className="p-3 rounded-xl border border-dashed border-border/70 text-center text-[10px] text-muted-foreground">
                    No {outputTypeLabel(savedOutputFilter).toLowerCase()} outputs yet.
                  </p>
                )}
            </section>
          </div>
        )}
      </div>

      {sharedModals}
    </div>
  );
}
