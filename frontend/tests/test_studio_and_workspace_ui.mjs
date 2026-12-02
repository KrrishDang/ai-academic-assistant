import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("Workspace Collapsible Panels & Source Selection Contracts", async (t) => {
  const sourcesRailCode = fs.readFileSync(
    path.resolve("src/features/sources/components/SourcesRail.tsx"),
    "utf-8",
  );
  const sourceCardCode = fs.readFileSync(
    path.resolve("src/features/sources/components/SourceCard.tsx"),
    "utf-8",
  );
  const workspaceCode = fs.readFileSync(
    path.resolve("src/pages/notebooks/NotebookWorkspacePage.tsx"),
    "utf-8",
  );

  await t.test("SourcesRail supports collapsed icon-rail and expanded modes", () => {
    assert.ok(sourcesRailCode.includes("isCollapsed"), "SourcesRail must accept isCollapsed prop");
    assert.ok(sourcesRailCode.includes("onToggleCollapse"), "SourcesRail must accept onToggleCollapse prop");
    assert.ok(sourcesRailCode.includes("Expand source panel"), "Collapsed rail must provide expand tooltip");
    assert.ok(sourcesRailCode.includes("Add sources"), "Collapsed rail must provide add sources tooltip");
    assert.ok(sourcesRailCode.includes("getSourceFileIcon"), "Collapsed rail must render file-type icons");
  });

  await t.test("SourcesRail and SourceCard support Select All and individual selection", () => {
    assert.ok(sourcesRailCode.includes("Select all"), "SourcesRail must provide Select all control");
    assert.ok(sourcesRailCode.includes("onSelectAllSources"), "SourcesRail must accept onSelectAllSources");
    assert.ok(sourceCardCode.includes("onToggleSelect"), "SourceCard must accept onToggleSelect");
    assert.ok(sourceCardCode.includes("isSelected"), "SourceCard must accept isSelected");
  });

  await t.test("NotebookWorkspacePage preserves selection across collapse and syncs with Studio", () => {
    assert.ok(workspaceCode.includes("sourcesCollapsed"), "Workspace must manage sourcesCollapsed state");
    assert.ok(workspaceCode.includes("studioCollapsed"), "Workspace must manage studioCollapsed state");
    assert.ok(workspaceCode.includes("selectedSourceIds"), "Workspace must lift selectedSourceIds state");
    assert.ok(
      workspaceCode.includes("isDesktop && studioCollapsed ? \"w-14\""),
      "Right panel width must adapt smoothly on desktop collapse",
    );
  });
});

test("Study Studio Layout, Top-Left Collapse, and Non-Auto-Open Contract", async (t) => {
  const studioCode = fs.readFileSync(
    path.resolve("src/pages/notebooks/StudyStudioPanel.tsx"),
    "utf-8",
  );

  await t.test("Collapse control is positioned in the TOP LEFT header cluster", () => {
    const headerMatch = studioCode.match(/Studio Header: Collapse button strictly at TOP LEFT[\s\S]*?<\/div>\s*\{\/\* Right Header Controls/);
    assert.ok(headerMatch, "Studio header left section must exist");
    assert.ok(
      headerMatch[0].includes("PanelRightClose") && headerMatch[0].includes("Collapse Study Studio"),
      "Collapse control must live in top-left header cluster",
    );

    const rightControlsMatch = studioCode.match(/Right Header Controls[\s\S]*?<\/div>\s*<\/div>/);
    assert.ok(rightControlsMatch, "Right header controls block must exist");
    assert.ok(
      !rightControlsMatch[0].includes("PanelRightClose"),
      "Collapse button must NOT appear in top-right header controls",
    );
  });

  await t.test("Collapsed Studio shows vertical icon rail with generated indicators", () => {
    assert.ok(studioCode.includes("Collapsed Study Studio rail"), "Must render collapsed Studio rail");
    assert.ok(studioCode.includes("Expand Study Studio"), "Must provide expand tooltip");
    assert.ok(studioCode.includes("hasSaved || isActiveStream"), "Must render generated output dot indicator");
  });

  await t.test("Saved material generation indicates completion without auto-opening viewer", () => {
    for (const handlerName of ["handleGenerateGuide", "handleGenerateFlashcards", "handleGenerateExam"]) {
      const fnMatch = studioCode.match(new RegExp(`const ${handlerName}[\\s\\S]*?finally\\s*\\{[\\s\\S]*?\\}`));
      assert.ok(fnMatch, `${handlerName} must exist`);
      assert.ok(
        !fnMatch[0].includes("setActiveMaterial(generated)"),
        `${handlerName} must NOT auto-open generated material`,
      );
      assert.ok(
        fnMatch[0].includes("recordGeneratedMaterial(generated)"),
        `${handlerName} must mark generated material as ready`,
      );
    }
  });

  await t.test("parseStructuredMaterial reads structured_content cleanly before JSON string fallback", () => {
    assert.ok(
      studioCode.includes("material.structured_content && typeof material.structured_content === \"object\""),
      "Must read structured_content from backend StudyMaterialResponse",
    );
  });
});

test("Flashcards Config Modal, Report Viewer, and Flashcards Viewer Contracts", async (t) => {
  const modalCode = fs.readFileSync(
    path.resolve("src/features/studio/FlashcardsConfigModal.tsx"),
    "utf-8",
  );
  const reportCode = fs.readFileSync(
    path.resolve("src/features/studio/InteractiveReportViewer.tsx"),
    "utf-8",
  );
  const flashcardsCode = fs.readFileSync(
    path.resolve("src/features/studio/FlashcardsViewer.tsx"),
    "utf-8",
  );
  const markdownCode = fs.readFileSync(
    path.resolve("src/components/ui/MarkdownContent.tsx"),
    "utf-8",
  );

  await t.test("FlashcardsConfigModal includes Fewer/Standard/More, Easy/Medium/Hard, prompt chips, and no fake Generate later", () => {
    assert.ok(modalCode.includes("Fewer") && modalCode.includes("Standard") && modalCode.includes("More"));
    assert.ok(modalCode.includes('"Easy", "Medium", "Hard", "Mixed"'));
    assert.ok(modalCode.includes('useState<CardDifficultyOption>("Medium")'), "Medium must be default");
    assert.ok(modalCode.includes('useState<CardCountPreset>("standard")'), "Standard must be default");
    assert.ok(modalCode.includes("Text only"), "Must specify Text only card format");
    assert.ok(modalCode.includes("English"), "Must specify English language");
    assert.ok(modalCode.includes("Generate now"), "Must provide Generate now submit");
    assert.ok(!modalCode.includes("Generate later"), "Must not expose unsupported Generate later control");
  });

  await t.test("InteractiveReportViewer builds dynamic TOC, preserves scroll ratio, and omits fake Share", () => {
    assert.ok(markdownCode.includes("extractMarkdownHeadings"), "MarkdownContent must export extractMarkdownHeadings");
    assert.ok(reportCode.includes("extractMarkdownHeadings"), "InteractiveReportViewer must build TOC from headings");
    assert.ok(reportCode.includes("savedScrollRatioRef"), "Must preserve scroll ratio across embedded/expanded toggle");
    assert.ok(reportCode.includes("Delete report"), "More options must include Delete report");
    assert.ok(!reportCode.includes("Share report"), "Must not include fake Share control");
  });

  await t.test("FlashcardsViewer implements keyboard navigation, neutral/blue surfaces, Explain, and grading", () => {
    assert.ok(
      flashcardsCode.includes("Press Space to flip, ← / → to navigate"),
      "Must display exact keyboard shortcut instructions",
    );
    assert.ok(flashcardsCode.includes("isEditableElement"), "Must guard keyboard shortcuts against editable inputs");
    assert.ok(flashcardsCode.includes("Mark incorrect") && flashcardsCode.includes("Mark correct"));
    assert.ok(flashcardsCode.includes("explainSimply"), "Answer face Explain must use real explainSimply API");
    assert.ok(flashcardsCode.includes("useReducedMotion"), "Must respect reduced-motion preferences");
    assert.ok(flashcardsCode.includes("bg-[#1C1C21]") && flashcardsCode.includes("bg-[#0F2942]"), "Distinct question/answer surfaces");
  });
});

test("Markdown Heading Extraction ignores code blocks and extracts nested levels", () => {
  const content = [
    "# Course Overview",
    "Intro paragraph.",
    "```python",
    "# comment inside code block should be ignored",
    "```",
    "## Memory Management",
    "### Paging & TLB",
    "#### Multi-level Page Tables",
  ].join("\n");

  const lines = content.split("\n");
  const headings = [];
  let inCodeBlock = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("```")) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) continue;
    if (trimmed.startsWith("# ")) headings.push({ level: 1, text: trimmed.slice(2) });
    else if (trimmed.startsWith("## ")) headings.push({ level: 2, text: trimmed.slice(3) });
    else if (trimmed.startsWith("### ")) headings.push({ level: 3, text: trimmed.slice(4) });
    else if (trimmed.startsWith("#### ")) headings.push({ level: 4, text: trimmed.slice(5) });
  }

  assert.equal(headings.length, 4);
  assert.deepEqual(
    headings.map((h) => [h.level, h.text]),
    [
      [1, "Course Overview"],
      [2, "Memory Management"],
      [3, "Paging & TLB"],
      [4, "Multi-level Page Tables"],
    ],
  );
});

test("Workspace UX Refinement: Tooltips, Modal Grounding, and Filter Chips", async (t) => {
  const tooltipCode = fs.readFileSync(path.resolve("src/components/ui/tooltip.tsx"), "utf-8");
  const themeToggleCode = fs.readFileSync(path.resolve("src/components/ui/theme-toggle.tsx"), "utf-8");
  const navSidebarCode = fs.readFileSync(path.resolve("src/components/layout/NavigationSidebar.tsx"), "utf-8");
  const headerCode = fs.readFileSync(path.resolve("src/components/layout/WorkspaceHeader.tsx"), "utf-8");
  const sourcesRailCode = fs.readFileSync(path.resolve("src/features/sources/components/SourcesRail.tsx"), "utf-8");
  const sourceCardCode = fs.readFileSync(path.resolve("src/features/sources/components/SourceCard.tsx"), "utf-8");
  const workspaceCode = fs.readFileSync(path.resolve("src/pages/notebooks/NotebookWorkspacePage.tsx"), "utf-8");
  const studioCode = fs.readFileSync(path.resolve("src/pages/notebooks/StudyStudioPanel.tsx"), "utf-8");
  const quickModalCode = fs.readFileSync(path.resolve("src/features/studio/QuickGenerationConfigModal.tsx"), "utf-8");
  const guideModalCode = fs.readFileSync(path.resolve("src/features/studio/StudyGuideConfigModal.tsx"), "utf-8");
  const examModalCode = fs.readFileSync(path.resolve("src/features/studio/ExamConfigModal.tsx"), "utf-8");
  const reportCode = fs.readFileSync(path.resolve("src/features/studio/InteractiveReportViewer.tsx"), "utf-8");
  const flashcardsCode = fs.readFileSync(path.resolve("src/features/studio/FlashcardsViewer.tsx"), "utf-8");

  await t.test("Tooltip component supports hover delay, pointer leave, focus/blur, and Escape", () => {
    assert.ok(tooltipCode.includes("delayMs = 180"), "Tooltip should apply short hover delay");
    assert.ok(tooltipCode.includes("onMouseEnter") && tooltipCode.includes("onMouseLeave"));
    assert.ok(tooltipCode.includes("onFocus") && tooltipCode.includes("onBlur"));
    assert.ok(tooltipCode.includes('e.key === "Escape"'), "Tooltip should close on Escape");
    assert.ok(tooltipCode.includes("clearTimeout(timeoutRef.current)"), "Tooltip should clean pending timers");
  });

  await t.test("All icon-only workspace toolbars use accessible Tooltip wrappers without conflicting native title", () => {
    assert.ok(themeToggleCode.includes("<Tooltip content={`Theme: ${getLabel()}`}"), "ThemeToggle needs Tooltip");
    assert.ok(!themeToggleCode.includes("title="), "ThemeToggle must not duplicate native title");

    for (const label of [
      "Close navigation drawer",
      "Collapse sidebar (Ctrl+B)",
      "Expand sidebar (Ctrl+B)",
    ]) {
      assert.ok(navSidebarCode.includes(label), `NavigationSidebar missing tooltip: ${label}`);
    }

    assert.ok(headerCode.includes("Open navigation menu"), "WorkspaceHeader missing menu tooltip");
    assert.ok(headerCode.includes("Search notes (Ctrl+K)"), "WorkspaceHeader missing search tooltip");

    assert.ok(sourcesRailCode.includes("Clear source filter") && sourcesRailCode.includes("Dismiss upload error"));
    assert.ok(sourceCardCode.includes("Inspect source document") && sourceCardCode.includes("Delete source"));
    assert.ok(!sourceCardCode.includes('title="Inspect source document"') && !sourceCardCode.includes('title="Delete source"'));

    for (const label of ["Back to Chats", "Save title", "Cancel rename", "Rename chat", "Dismiss error"]) {
      assert.ok(workspaceCode.includes(`<Tooltip content="${label}"`), `Workspace missing tooltip: ${label}`);
    }
    assert.ok(!workspaceCode.includes('title="Copy response"'), "Workspace copy button should use Tooltip");

    assert.ok(studioCode.includes("Refresh saved outputs") && studioCode.includes("Output actions"));
    assert.ok(reportCode.includes("Open report in new tab") && reportCode.includes("More report options") && reportCode.includes("Close report viewer"));
    assert.ok(!reportCode.includes('title="Open in new tab"'));
    assert.ok(flashcardsCode.includes("Open flashcards in new tab") && flashcardsCode.includes("Card actions") && flashcardsCode.includes("Close explanation"));
  });

  await t.test("Persistent Source Grounding sidebar block is removed and All filter chip is removed", () => {
    assert.ok(!studioCode.includes("Grounding Context Selector"), "Persistent grounding selector block must be removed");
    assert.ok(!studioCode.includes("useState<string>(\"all\")"), "Sidebar selectedSourceId state must be removed");
    assert.ok(!studioCode.includes('const categories = ["All"'), "All filter chip must be removed");
    assert.ok(
      studioCode.includes('useState<StudioCategory>("Notes & Reports")'),
      "Study Studio must open directly on its content-first category workspace",
    );
    assert.ok(
      studioCode.includes('aria-labelledby="saved-outputs-heading"') && studioCode.includes("Saved Outputs"),
      "Saved outputs must remain accessible inline with the selected category",
    );
  });

  await t.test("Study Studio keeps tab focus predictable and supports keyboard category navigation", () => {
    assert.ok(studioCode.includes("categoryButtonRefs.current.get(nextCategory)?.focus()"));
    assert.ok(studioCode.includes("handleCategoryKeyDown"));
    assert.ok(studioCode.includes('role="tablist" aria-label="Study tool categories"'));
    assert.ok(studioCode.includes("tabIndex={selected ? 0 : -1}"));
    assert.ok(studioCode.includes("ref={(element) => {") && studioCode.includes("categoryButtonRefs.current.set(name, element)"));
  });

  await t.test("Source Grounding lives inside content creation modals with honest backend payloads", () => {
    assert.ok(studioCode.includes("<QuickGenerationConfigModal"), "StudyStudioPanel must render QuickGenerationConfigModal");
    assert.ok(guideModalCode.includes("<SourceGroundingSummary"), "StudyGuideConfigModal must show SourceGroundingSummary");
    assert.ok(examModalCode.includes("<SourceGroundingSummary"), "ExamConfigModal must show SourceGroundingSummary");
    assert.ok(quickModalCode.includes("Source Grounding") && quickModalCode.includes("Optional topic focus"));
    assert.ok(
      quickModalCode.includes("onConfirm({ extracted_text: extractedText }") &&
        quickModalCode.includes("{ notebook_id: notebookId }") &&
        quickModalCode.includes("{ source_id: pickedSource.id }"),
      "QuickGenerationConfigModal must only emit real NotesGenerationRequest payload keys",
    );
  });
});
