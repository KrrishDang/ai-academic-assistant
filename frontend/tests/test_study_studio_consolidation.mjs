import assert from "node:assert/strict";
import { after, test } from "node:test";
import React from "react";
import { createServer } from "vite";
import {
  findLatestMaterialForType,
  isCurrentSavedOutputRequest,
  mergeSavedMaterial,
  nextSavedOutputRequestVersion,
} from "../src/features/studio/savedOutputs.mjs";

const vite = await createServer({
  configFile: "vite.config.ts",
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "silent",
});
const { StudyStudioPanel } = await vite.ssrLoadModule("/src/pages/notebooks/StudyStudioPanel.tsx");
const originalFetch = globalThis.fetch;
globalThis.fetch = async () => ({ ok: true, json: async () => [] });
after(async () => {
  globalThis.fetch = originalFetch;
  await vite.close();
});

const studio = await (await import("node:fs/promises")).readFile(
  new URL("../src/pages/notebooks/StudyStudioPanel.tsx", import.meta.url),
  "utf8",
);

function createComponentHarness(initialMaterials, initiallyCollapsed = true) {
  const internals = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;
  const savedDispatcher = internals.ReactCurrentDispatcher.current;
  const hookValues = [];
  let hookCursor = 0;
  let stateCursor = 0;
  let isCollapsed = initiallyCollapsed;
  const previousRefs = new Map();
  const toast = { success() {}, error() {}, info() {}, warning() {} };
  const effectSlots = [];
  let fetchEffectIndex;
  let pendingEffects = [];
  const focusEvents = [];
  const sameDependencies = (left, right) =>
    left && right && left.length === right.length && left.every((value, index) => Object.is(value, right[index]));
  const dispatcher = {
    useState(initialValue) {
      const index = hookCursor++;
      if (!(index in hookValues)) {
        hookValues[index] = stateCursor === 0
          ? initialMaterials
          : stateCursor === 1
            ? false
            : typeof initialValue === "function" ? initialValue() : initialValue;
      }
      stateCursor += 1;
      return [hookValues[index], (nextValue) => {
        hookValues[index] = typeof nextValue === "function" ? nextValue(hookValues[index]) : nextValue;
      }];
    },
    useRef(initialValue) {
      const index = hookCursor++;
      if (!(index in hookValues)) hookValues[index] = { current: initialValue };
      return hookValues[index];
    },
    useEffect(callback, dependencies) {
      const index = hookCursor++;
      const previous = effectSlots[index];
      if (fetchEffectIndex === undefined) fetchEffectIndex = index;
      if (!previous || !sameDependencies(previous.dependencies, dependencies)) pendingEffects.push({ index, callback });
      effectSlots[index] = { dependencies, callback };
    },
    useCallback(callback, dependencies) {
      const index = hookCursor++;
      const previous = hookValues[index];
      if (!previous || !sameDependencies(previous.dependencies, dependencies)) hookValues[index] = { callback, dependencies };
      return hookValues[index].callback;
    },
    useContext() { hookCursor += 1; return toast; },
  };

  const attachRefs = (tree) => {
    const nextRefs = new Map();
    for (const element of elementsIn(tree)) {
      if (element.ref) nextRefs.set(element.ref, element);
    }
    for (const [ref, element] of previousRefs) {
      if (typeof ref === "function") ref(null);
      else if (ref && typeof ref === "object") ref.current = null;
    }
    for (const [ref, element] of nextRefs) {
      const focusName = element.type === "h3"
        ? "heading:" + textContent(element.props.children)
        : typeof element.props.children === "string"
        ? element.props.children
        : element.props["aria-label"] || String(element.type);
      const node = { focus: () => focusEvents.push(focusName) };
      if (typeof ref === "function") ref(node);
      else if (ref && typeof ref === "object") ref.current = node;
    }
    previousRefs.clear();
    nextRefs.forEach((element, ref) => previousRefs.set(ref, element));
  };

  const render = () => {
    hookCursor = 0;
    stateCursor = 0;
    internals.ReactCurrentDispatcher.current = dispatcher;
    try {
      const tree = StudyStudioPanel({
        notebookId: "notebook-1", notebookTitle: "Systems", sources: [], isCollapsed,
        onToggleCollapse: () => { isCollapsed = false; },
      });
      attachRefs(tree);
      const effects = pendingEffects;
      pendingEffects = [];
      effects.forEach(({ index, callback }) => {
        if (index !== fetchEffectIndex) callback(); // keep the list request deterministic in component interaction tests
      });
      return tree;
    } finally {
      internals.ReactCurrentDispatcher.current = savedDispatcher;
    }
  };
  return { render, focusEvents, get isCollapsed() { return isCollapsed; } };
}

function elementsIn(tree, found = []) {
  if (Array.isArray(tree)) tree.forEach((child) => elementsIn(child, found));
  else if (React.isValidElement(tree)) {
    found.push(tree);
    elementsIn(tree.props.children, found);
  }
  return found;
}

function clickByAccessibleName(tree, name) {
  const button = elementsIn(tree).find((element) => element.type === "button" && element.props["aria-label"] === name);
  assert.ok(button, `Expected an accessible button named ${name}`);
  button.props.onClick();
}

function clickByButtonText(tree, text) {
  const button = elementsIn(tree).find((element) => element.props.onClick && textContent(element.props.children).includes(text));
  assert.ok(button, `Expected a Button with text ${text}`);
  button.props.onClick();
}

function textContent(node) {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textContent).join("");
  if (React.isValidElement(node)) return textContent(node.props.children);
  return "";
}

test("Study Studio exposes compact category tabs and an inline Saved Outputs library", () => {
  for (const category of ["Notes & Reports", "Exam Preparation", "Learning & Revision"]) {
    assert.ok(studio.includes(`name: "${category}"`), `Missing parent category ${category}`);
  }
  assert.match(studio, /role="tablist" aria-label="Study tool categories"/);
  assert.match(studio, /aria-labelledby="saved-outputs-heading"/);
  assert.match(studio, /Refresh saved outputs/);
});

test("Every original generation mode remains mapped to its original tool handler and parent category", () => {
  const expected = {
    "Interactive Report": "Notes & Reports",
    "Comprehensive Notes": "Notes & Reports",
    "Executive Summary": "Notes & Reports",
    "Exam Simulator": "Exam Preparation",
    "MCQ Quiz": "Exam Preparation",
    "Viva Prep": "Exam Preparation",
    "5-Mark Answer": "Exam Preparation",
    "10-Mark Answer": "Exam Preparation",
    "Flashcards Deck": "Learning & Revision",
    "Explain Simply": "Learning & Revision",
  };
  for (const [tool, category] of Object.entries(expected)) {
    const escaped = tool.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.match(studio, new RegExp(`name: "${escaped}"[\\s\\S]{0,180}category: "${category}"`), `${tool} must remain in ${category}`);
  }
  assert.match(studio, /generateStudyGuide\(notebookId, payload\)/);
  assert.match(studio, /generateExamPaper\(notebookId, payload\)/);
  assert.match(studio, /generateNotebookFlashcards\(notebookId/);
});

test("Collapsed saved-output shortcut opens the latest matching artifact and otherwise starts that tool", () => {
  assert.match(studio, /handleCollapsedToolClick/);
  assert.match(studio, /findLatestMaterialForType\(materials, tool\.materialType\)/);
  assert.match(studio, /if \(savedMaterial\)\s*\{\s*handleOpenMaterial\(savedMaterial\)/);
  assert.match(studio, /runStudioTool\(tool\)/);
});

test("Saved Outputs request versions reject older responses and generated entries are deduplicated", () => {
  assert.ok(studio.includes("nextSavedOutputRequestVersion("));
  assert.ok(studio.includes("isCurrentSavedOutputRequest(requestVersion, savedOutputRequestVersionRef.current)"));
  assert.ok(studio.includes("mergeSavedMaterial(prev, generated)"));
});

test("Collapsed shortcuts select the latest existing output or fall back to generation", () => {
  const older = { id: "older", material_type: "exam_paper" };
  const newest = { id: "newest", material_type: "exam_paper" };
  assert.equal(findLatestMaterialForType([newest, older], "exam_paper"), newest);
  assert.equal(findLatestMaterialForType([], "exam_paper"), undefined);
  assert.equal(findLatestMaterialForType([], undefined), undefined);
});

test("Collapsed rail interaction expands and opens the saved Interactive Report viewer", () => {
  const savedReport = {
    id: "report-1",
    notebook_id: "notebook-1",
    material_type: "study_guide",
    title: "Saved report",
    content: "# Report",
    structured_content: null,
    generation_status: "completed",
    configuration: {},
    source_references: [],
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  };
  const component = createComponentHarness([savedReport]);
  const collapsedTree = component.render();
  clickByAccessibleName(collapsedTree, "Interactive Report");
  const expandedTree = component.render();
  const viewer = elementsIn(expandedTree).find((element) => typeof element.type === "function" && element.type.name === "InteractiveReportViewer");

  assert.equal(component.isCollapsed, false);
  assert.ok(viewer, "Saved output should open in the existing report viewer");
  assert.equal(viewer.props.title, "Saved report");
});

test("Collapsed rail interaction expands and opens generation configuration when no output exists", () => {
  const component = createComponentHarness([]);
  const collapsedTree = component.render();
  clickByAccessibleName(collapsedTree, "Exam Simulator");
  const expandedTree = component.render();
  const examConfig = elementsIn(expandedTree).find((element) => typeof element.type === "function" && element.type.name === "ExamConfigModal");

  assert.equal(component.isCollapsed, false);
  assert.ok(examConfig, "Missing output should open the Exam Simulator configuration component");
  assert.equal(examConfig.props.open, true);
});

test("Category tabs switch the mode list and move focus into the selected category", () => {
  const component = createComponentHarness([], false);
  let tree = component.render();
  component.focusEvents.length = 0;

  clickByAccessibleName(tree, "Exam Preparation");
  tree = component.render();
  assert.deepEqual(component.focusEvents, [], "pointer selection should not move focus away from the chosen tab");
  assert.ok(elementsIn(tree).some((element) => element.type === "button" && element.props["aria-label"] === "MCQ Quiz"));
  assert.ok(!elementsIn(tree).some((element) => element.type === "button" && element.props["aria-label"] === "Comprehensive Notes"));

  const tab = elementsIn(tree).find((element) => element.type === "button" && element.props["aria-label"] === "Learning & Revision");
  tab.props.onKeyDown({ key: "ArrowRight", preventDefault() {} });
  tree = component.render();
  assert.deepEqual(component.focusEvents, ["Notes & Reports"], "arrow navigation should focus the wrapped-to category tab");
  assert.ok(elementsIn(tree).some((element) => element.type === "button" && element.props["aria-label"] === "Comprehensive Notes"));
  assert.equal(elementsIn(tree).find((element) => element.type === "button" && element.props["aria-label"] === "Notes & Reports").props["aria-selected"], true);

  component.focusEvents.length = 0;
  const selectedTab = elementsIn(tree).find((element) => element.type === "button" && element.props["aria-label"] === "Notes & Reports");
  selectedTab.props.onKeyDown({ key: "Enter", preventDefault() {} });
  tree = component.render();
  assert.deepEqual(component.focusEvents, ["heading:Notes & Reports"], "keyboard activation should focus the selected category mode heading");

  const panel = elementsIn(tree).find((element) => element.props.role === "tabpanel");
  panel.props.onKeyDown({ key: "Escape", preventDefault() {} });
  assert.deepEqual(component.focusEvents, ["heading:Notes & Reports", "Notes & Reports"], "Escape should restore focus to the selected category tab");
});

test("Selecting a quick tool opens its existing configuration and generation completes in the viewer", async () => {
  let requestBody;
  globalThis.fetch = async (_url, options) => {
    requestBody = JSON.parse(options.body);
    const chunk = new TextEncoder().encode("event: delta\ndata: {\"text\":\"Generated notes\"}\n\nevent: done\ndata: {}\n\n");
    return {
      ok: true,
      body: { getReader: () => ({ read: async () => ({ value: chunk, done: true }) }) },
    };
  };
  const component = createComponentHarness([] , false);
  let tree = component.render();
  clickByAccessibleName(tree, "Comprehensive Notes");
  tree = component.render();
  const config = elementsIn(tree).find((element) => typeof element.type === "function" && element.type.name === "QuickGenerationConfigModal");
  assert.ok(config?.props.open);
  assert.equal(config.props.tool.name, "Comprehensive Notes");
  config.props.onConfirm({ notebook_id: "notebook-1", extracted_text: "Atomic structure" }, "1 source");
  await new Promise((resolve) => setTimeout(resolve, 0));
  tree = component.render();
  const viewer = elementsIn(tree).find((element) => typeof element.type === "function" && element.type.name === "InteractiveReportViewer");
  assert.equal(requestBody.notebook_id, "notebook-1");
  assert.equal(viewer?.props.content, "Generated notes");
  globalThis.fetch = async () => ({ ok: true, json: async () => [] });
});

test("Saved Outputs shows a useful empty state and filters output types", () => {
  let tree = createComponentHarness([], false).render();
  assert.ok(elementsIn(tree).some((element) => textContent(element.props.children).includes("No saved outputs yet")));

  const report = {
    id: "report-2", notebook_id: "notebook-1", material_type: "study_guide", title: "Cell structure",
    content: "Report body", structured_content: null, generation_status: "completed", configuration: {},
    source_references: [{ source_id: "source-1", title: "Biology Notes" }],
    created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z",
  };
  const exam = { ...report, id: "exam-1", material_type: "exam_paper", title: "Practice exam" };
  const component = createComponentHarness([report, exam], false);
  tree = component.render();
  assert.ok(elementsIn(tree).some((element) => textContent(element.props.children).includes("Biology Notes")));
  const reportFilter = elementsIn(tree).find((element) => element.type === "button" && textContent(element.props.children) === "Interactive Report");
  reportFilter.props.onClick();
  tree = component.render();
  const renderedText = elementsIn(tree).map((element) => textContent(element.props.children));
  assert.ok(renderedText.some((text) => text.includes("Cell structure")), JSON.stringify(renderedText.filter((text) => text.includes("Cell") || text.includes("Practice") || text === "Interactive Report")));
  assert.ok(!renderedText.some((text) => text.includes("Practice exam")));
});

test("An older pending list response cannot erase generated output and repeated IDs stay unique", () => {
  const generated = { id: "saved-1", material_type: "study_guide" };
  const staleList = [{ id: "old-1", material_type: "study_guide" }];
  const firstRequest = nextSavedOutputRequestVersion(0);
  const generationInvalidatesPendingRequest = nextSavedOutputRequestVersion(firstRequest);
  let materials = mergeSavedMaterial([], generated);

  if (isCurrentSavedOutputRequest(firstRequest, generationInvalidatesPendingRequest)) {
    materials = staleList;
  }
  materials = mergeSavedMaterial(materials, generated);

  assert.deepEqual(materials, [generated]);
  assert.equal(isCurrentSavedOutputRequest(firstRequest, generationInvalidatesPendingRequest), false);
});
