/**
 * An in-memory stand-in for the Rust backend, used only by demo mode (demo.html). It answers
 * the same commands with the same shapes, so the real interface runs unchanged in a browser
 * for design review and website screenshots.
 */
import type {
  Anchor,
  Flashcard,
  GoalStatus,
  GoalTarget,
  Highlight,
  HighlightColor,
  Notebook,
  Page,
  Rating,
  ReviewItem,
  Source,
  SourceKind,
  StudyOverview,
} from "@/lib/api";
import { CARDS, HIGHLIGHTS, LEARNING_NOTES, SUMMARY_PAGE } from "./content";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const now = Date.now();
let counter = 0;
function newId(prefix: string): string {
  counter += 1;
  return `${prefix}-${counter}`;
}

type NotebookRow = Omit<Notebook, "sourceCount" | "pageCount" | "dueCards">;

const notebooks: NotebookRow[] = [
  {
    id: "psych",
    title: "Cognitive Psychology",
    description: "PSY 210. Midterm on 14 March, chapters 4 to 7.",
    icon: "brain",
    color: "violet",
    createdAt: now - 40 * DAY,
    updatedAt: now - 5 * MINUTE,
  },
  {
    id: "chem",
    title: "Organic Chemistry",
    description: "CHEM 201 lectures and problem sets.",
    icon: "flask-conical",
    color: "green",
    createdAt: now - 60 * DAY,
    updatedAt: now - 1 * DAY,
  },
  {
    id: "origin",
    title: "On the Origin of Species",
    description: "Reading Darwin slowly, one chapter a week.",
    icon: "sprout",
    color: "amber",
    createdAt: now - 20 * DAY,
    updatedAt: now - 2 * DAY,
  },
  {
    id: "teach",
    title: "Year 10 Biology",
    description: "Unit plans, worksheets and diagrams for my classes.",
    icon: "graduation-cap",
    color: "blue",
    createdAt: now - 90 * DAY,
    updatedAt: now - 3 * DAY,
  },
  {
    id: "linalg",
    title: "Linear Algebra",
    description: "MATH 221 with lecture videos.",
    icon: "sigma",
    color: "slate",
    createdAt: now - 30 * DAY,
    updatedAt: now - 6 * DAY,
  },
  {
    id: "spanish",
    title: "Spanish B1",
    description: "Vocabulary, grammar notes and podcasts.",
    icon: "languages",
    color: "rose",
    createdAt: now - 70 * DAY,
    updatedAt: now - 8 * DAY,
  },
];

function source(
  partial: Partial<Source> & Pick<Source, "id" | "notebookId" | "kind" | "title">,
): Source {
  return {
    author: null,
    filePath: null,
    url: null,
    sizeBytes: null,
    totalUnits: null,
    location: null,
    progress: 0,
    lastOpenedAt: null,
    completedAt: null,
    createdAt: now - 10 * DAY,
    updatedAt: now - DAY,
    highlightCount: 0,
    ...partial,
  };
}

const sources: Source[] = [
  source({
    id: "learning",
    notebookId: "psych",
    kind: "markdown",
    title: "The Science of Learning",
    author: "Lecture notes, week 5",
    filePath: "/demo/learning.md",
    sizeBytes: 4_812,
    progress: 0.42,
    location: JSON.stringify({ scroll: 0 }),
    lastOpenedAt: now - 5 * MINUTE,
  }),
  source({
    id: "lecture",
    notebookId: "psych",
    kind: "pdf",
    title: "Memory and Forgetting",
    author: "Lecture 6 slides",
    filePath: "/demo/memory-and-forgetting.pdf",
    sizeBytes: 182_000,
    totalUnits: 6,
    progress: 0.5,
    lastOpenedAt: now - 3 * 60 * MINUTE,
  }),
  source({
    id: "curve",
    notebookId: "psych",
    kind: "image",
    title: "Forgetting curve with spaced reviews",
    filePath: "/demo/forgetting-curve.svg",
    sizeBytes: 3_100,
    progress: 1,
    completedAt: now - 2 * DAY,
  }),
  ...[
    ["working-memory", "Working memory model", "working-memory-model.svg", 6_900],
    ["leitner", "Leitner boxes", "leitner-boxes.svg", 5_200],
    ["encoding", "Encoding, storage and retrieval", "encoding-storage-retrieval.svg", 4_800],
    ["week-plan", "Study plan, week 6", "week-6-plan.svg", 5_600],
    ["serial", "Serial position curve", "serial-position-curve.svg", 3_900],
    ["whiteboard", "Whiteboard: levels of processing", "levels-of-processing.svg", 3_300],
  ].map(([id, title, file, size], i) =>
    source({
      id: String(id),
      notebookId: "psych",
      kind: "image",
      title: String(title),
      filePath: `/demo/${file}`,
      sizeBytes: Number(size),
      progress: 1,
      createdAt: now - (i + 1) * DAY,
    }),
  ),
  source({
    id: "seminar",
    notebookId: "psych",
    kind: "docx",
    title: "Seminar questions",
    author: "Dr. Okello",
    filePath: "/demo/seminar-questions.docx",
    sizeBytes: 9_400,
    progress: 0.1,
  }),
  source({
    id: "talk",
    notebookId: "psych",
    kind: "youtube",
    title: "How retrieval practice works",
    url: "https://www.youtube.com/watch?v=demo0000000",
  }),
  source({
    id: "sn2",
    notebookId: "chem",
    kind: "pdf",
    title: "Nucleophilic substitution",
    author: "Lecture 7",
    filePath: "/demo/memory-and-forgetting.pdf",
    totalUnits: 6,
    progress: 0.18,
    lastOpenedAt: now - DAY,
  }),
  source({
    id: "darwin",
    notebookId: "origin",
    kind: "epub",
    title: "On the Origin of Species",
    author: "Charles Darwin",
    progress: 0.31,
    lastOpenedAt: now - 2 * DAY,
  }),
  source({
    id: "unit",
    notebookId: "teach",
    kind: "docx",
    title: "Unit plan: cells and organisation",
    filePath: "/demo/seminar-questions.docx",
  }),
];

const pages: Page[] = [
  {
    id: "summary",
    notebookId: "psych",
    parentId: null,
    title: "Exam summary",
    icon: "notebook-pen",
    sortOrder: 1,
    createdAt: now - 6 * DAY,
    updatedAt: now - 2 * 60 * MINUTE,
    content: JSON.stringify(SUMMARY_PAGE),
  },
  {
    id: "spacing",
    notebookId: "psych",
    parentId: "summary",
    title: "Spacing effect",
    icon: null,
    sortOrder: 2,
    createdAt: now - 5 * DAY,
    updatedAt: now - 5 * DAY,
    content: "[]",
  },
  {
    id: "questions",
    notebookId: "psych",
    parentId: null,
    title: "Questions for seminar",
    icon: "lightbulb",
    sortOrder: 3,
    createdAt: now - 4 * DAY,
    updatedAt: now - 4 * DAY,
    content: "[]",
  },
];

const highlights: Highlight[] = HIGHLIGHTS.map((h, i) => ({
  id: `hl-${i}`,
  sourceId: "learning",
  anchor: { type: "text", prefix: "" },
  quote: h.quote,
  note: h.note,
  color: h.color,
  createdAt: now - (HIGHLIGHTS.length - i) * 60 * MINUTE,
  updatedAt: now - (HIGHLIGHTS.length - i) * 60 * MINUTE,
  sourceTitle: "The Science of Learning",
  sourceKind: "markdown",
}));

// Notes on whole images.
highlights.push(
  ...[
    ["curve", "Forgetting curve with spaced reviews", "Each review resets the curve higher."],
    ["leitner", "Leitner boxes", "Box 1 daily is how Cerebral treats a card you forgot."],
    ["leitner", "Leitner boxes", "Compare with the FSRS intervals in the app."],
  ].map(([sourceId, sourceTitle, note], i) => ({
    id: `img-note-${i}`,
    sourceId: String(sourceId),
    anchor: { type: "note" } as const,
    quote: "",
    note: String(note),
    color: "yellow" as const,
    createdAt: now - (i + 2) * DAY,
    updatedAt: now - (i + 2) * DAY,
    sourceTitle: String(sourceTitle),
    sourceKind: "image" as const,
  })),
);

function card(partial: Partial<Flashcard> & Pick<Flashcard, "front" | "back">): Flashcard {
  return {
    id: newId("card"),
    notebookId: "psych",
    sourceId: "learning",
    highlightId: null,
    due: now - MINUTE,
    state: "review",
    stability: 4,
    difficulty: 5,
    elapsedDays: 3,
    scheduledDays: 3,
    reps: 3,
    lapses: 0,
    lastReview: now - 3 * DAY,
    createdAt: now - 12 * DAY,
    updatedAt: now - 3 * DAY,
    ...partial,
  };
}

const flashcards: Flashcard[] = [
  ...CARDS.map((c) => card(c)),
  ...Array.from({ length: 12 }, (_, i) =>
    card({ front: `Chemistry card ${i + 1}`, back: "Answer", notebookId: "chem", sourceId: null }),
  ),
];

const goals = new Map<string, { target: GoalTarget; createdAt: number }>([
  ["lecture", { target: { kind: "finishBy", deadline: now + 9 * DAY }, createdAt: now - 5 * DAY }],
  ["darwin", { target: { kind: "dailyMinutes", minutes: 20 }, createdAt: now - 14 * DAY }],
]);

function notFound(what: string): never {
  throw { kind: "notFound", message: `${what} not found` };
}

function withCounts(row: NotebookRow): Notebook {
  return {
    ...row,
    sourceCount: sources.filter((s) => s.notebookId === row.id).length,
    pageCount: pages.filter((p) => p.notebookId === row.id).length,
    dueCards: flashcards.filter((c) => c.notebookId === row.id && c.due <= Date.now()).length,
  };
}

function withHighlightCount(s: Source): Source {
  return { ...s, highlightCount: highlights.filter((h) => h.sourceId === s.id).length };
}

function findSource(id: unknown) {
  return sources.find((s) => s.id === id) ?? notFound("Source");
}

function summary(page: Page) {
  const { content: _content, ...rest } = page;
  return rest;
}

const INTERVALS = { again: MINUTE, hard: 8 * MINUTE, good: 3 * DAY, easy: 9 * DAY };

function goalStatus(sourceId: string): GoalStatus | null {
  const goal = goals.get(sourceId);
  const s = sources.find((x) => x.id === sourceId);
  if (!goal || !s) return null;
  const progress = s.progress ?? 0;
  if (goal.target.kind === "dailyMinutes") {
    return {
      sourceId,
      target: goal.target,
      createdAt: goal.createdAt,
      health: "onTrack",
      progress,
      minutesToday: 24,
      metToday: true,
      streakDays: 9,
    };
  }
  const daysLeft = Math.ceil((goal.target.deadline - now) / DAY);
  return {
    sourceId,
    target: goal.target,
    createdAt: goal.createdAt,
    health: "onTrack",
    progress,
    minutesToday: 14,
    metToday: true,
    streakDays: 4,
    daysLeft,
    dailyProgressNeeded: (1 - progress) / daysLeft,
    expectedProgress: 0.36,
  };
}

function overview(): StudyOverview {
  const minutes = [25, 40, 0, 32, 55, 18, 38];
  const last7Days = minutes.map((m, i) => {
    const date = new Date(now - (6 - i) * DAY);
    const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return { day, minutes: m, reviews: m ? 20 : 0 };
  });
  const continueReading = sources
    .filter((s) => s.lastOpenedAt && (s.progress ?? 0) < 0.995 && s.kind !== "image")
    .sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0))
    .slice(0, 6)
    .map((s) => {
      const nb = notebooks.find((n) => n.id === s.notebookId) ?? notFound("Notebook");
      return {
        source: withHighlightCount(s),
        notebookTitle: nb.title,
        notebookIcon: nb.icon,
      };
    });
  return {
    minutesToday: 38,
    reviewsToday: 24,
    dueCards: flashcards.filter((c) => c.due <= Date.now()).length,
    streakDays: 12,
    last7Days,
    continueReading,
  };
}

type Args = Record<string, unknown>;

const handlers: Record<string, (args: Args) => unknown> = {
  list_notebooks: () => [...notebooks].sort((a, b) => b.updatedAt - a.updatedAt).map(withCounts),
  get_notebook: ({ id }) => withCounts(notebooks.find((n) => n.id === id) ?? notFound("Notebook")),
  create_notebook: ({ input }) => {
    const i = input as { title: string; description?: string; icon?: string; color?: string };
    const row: NotebookRow = {
      id: newId("nb"),
      title: i.title.trim(),
      description: i.description ?? "",
      icon: i.icon ?? "book-open",
      color: i.color ?? "blue",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    notebooks.push(row);
    return withCounts(row);
  },
  update_notebook: ({ id, patch }) => {
    const row = notebooks.find((n) => n.id === id) ?? notFound("Notebook");
    Object.assign(
      row,
      Object.fromEntries(Object.entries(patch as object).filter(([, v]) => v != null)),
    );
    return withCounts(row);
  },
  delete_notebook: ({ id }) => {
    const i = notebooks.findIndex((n) => n.id === id);
    if (i >= 0) notebooks.splice(i, 1);
    return null;
  },

  list_sources: ({ notebookId }) =>
    sources.filter((s) => s.notebookId === notebookId).map(withHighlightCount),
  get_source: ({ id }) => withHighlightCount(findSource(id)),
  open_source: ({ id }) => {
    const s = findSource(id);
    s.lastOpenedAt = Date.now();
    return withHighlightCount(s);
  },
  rename_source: ({ id, title }) => {
    const s = findSource(id);
    s.title = String(title);
    return withHighlightCount(s);
  },
  apply_source_metadata: ({ id, metadata }) => {
    const s = findSource(id);
    const m = metadata as { totalUnits?: number | null };
    if (m.totalUnits) s.totalUnits = m.totalUnits;
    return withHighlightCount(s);
  },
  update_source_progress: ({ id, update }) => {
    const s = findSource(id);
    const u = update as { progress: number; location?: string | null };
    s.progress = u.progress;
    if (u.location) s.location = u.location;
    return null;
  },
  delete_source: ({ id }) => {
    const i = sources.findIndex((s) => s.id === id);
    if (i >= 0) sources.splice(i, 1);
    return null;
  },
  read_text_source: ({ id }) => {
    findSource(id);
    return LEARNING_NOTES;
  },
  import_sources: () => ({ imported: [], failed: [] }),
  add_link_source: ({ notebookId, url, title }) => {
    const kind: SourceKind = String(url).includes("youtu") ? "youtube" : "link";
    const s = source({
      id: newId("src"),
      notebookId: String(notebookId),
      kind,
      title: (title as string | null) ?? String(url),
      url: String(url),
    });
    sources.push(s);
    return s;
  },

  list_pages: ({ notebookId }) => pages.filter((p) => p.notebookId === notebookId).map(summary),
  get_page: ({ id }) => pages.find((p) => p.id === id) ?? notFound("Page"),
  create_page: ({ notebookId, parentId, title }) => {
    const page: Page = {
      id: newId("page"),
      notebookId: String(notebookId),
      parentId: (parentId as string | null) ?? null,
      title: (title as string | null) ?? "",
      icon: null,
      sortOrder: pages.length + 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      content: "[]",
    };
    pages.push(page);
    return page;
  },
  update_page: ({ id, patch }) => {
    const page = pages.find((p) => p.id === id) ?? notFound("Page");
    const p = patch as { title?: string | null; icon?: string | null; content?: string | null };
    if (p.title != null) page.title = p.title;
    if (p.icon != null) page.icon = p.icon || null;
    if (p.content != null) page.content = p.content;
    page.updatedAt = Date.now();
    return summary(page);
  },
  delete_page: ({ id }) => {
    const i = pages.findIndex((p) => p.id === id);
    if (i >= 0) pages.splice(i, 1);
    return null;
  },

  list_highlights: ({ sourceId }) => highlights.filter((h) => h.sourceId === sourceId),
  list_notebook_highlights: ({ notebookId }) =>
    highlights.filter((h) => findSource(h.sourceId).notebookId === notebookId),
  create_highlight: ({ input }) => {
    const i = input as {
      sourceId: string;
      anchor: Anchor;
      quote: string;
      note?: string | null;
      color?: HighlightColor | null;
    };
    const s = findSource(i.sourceId);
    const h: Highlight = {
      id: newId("hl"),
      sourceId: i.sourceId,
      anchor: i.anchor,
      quote: i.quote,
      note: i.note ?? "",
      color: i.color ?? "yellow",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      sourceTitle: s.title,
      sourceKind: s.kind,
    };
    highlights.push(h);
    return h;
  },
  update_highlight: ({ id, patch }) => {
    const h = highlights.find((x) => x.id === id) ?? notFound("Highlight");
    const p = patch as { note?: string | null; color?: HighlightColor | null };
    if (p.note != null) h.note = p.note;
    if (p.color != null) h.color = p.color;
    return h;
  },
  delete_highlight: ({ id }) => {
    const i = highlights.findIndex((h) => h.id === id);
    if (i >= 0) highlights.splice(i, 1);
    return null;
  },

  list_flashcards: ({ notebookId }) => flashcards.filter((c) => c.notebookId === notebookId),
  create_flashcard: ({ input }) => {
    const i = input as { notebookId: string; front: string; back: string };
    const c = card({ ...i, state: "new", due: Date.now(), reps: 0 });
    flashcards.push(c);
    return c;
  },
  update_flashcard: ({ id, patch }) => {
    const c = flashcards.find((x) => x.id === id) ?? notFound("Flashcard");
    Object.assign(c, patch);
    return c;
  },
  delete_flashcard: ({ id }) => {
    const i = flashcards.findIndex((c) => c.id === id);
    if (i >= 0) flashcards.splice(i, 1);
    return null;
  },
  get_review_queue: ({ notebookId, limit }): ReviewItem[] =>
    flashcards
      .filter((c) => c.due <= Date.now() && (!notebookId || c.notebookId === notebookId))
      .slice(0, (limit as number | null) ?? 200)
      .map((c) => ({ card: c, intervals: INTERVALS })),
  review_flashcard: ({ id, rating }) => {
    const c = flashcards.find((x) => x.id === id) ?? notFound("Flashcard");
    c.due = Date.now() + INTERVALS[rating as Rating];
    c.reps += 1;
    return c;
  },

  set_goal: ({ sourceId, target }) => {
    goals.set(String(sourceId), { target: target as GoalTarget, createdAt: Date.now() });
    return null;
  },
  clear_goal: ({ sourceId }) => {
    goals.delete(String(sourceId));
    return null;
  },
  list_goal_statuses: ({ notebookId }) =>
    [...goals.keys()]
      .filter((id) => !notebookId || sources.find((s) => s.id === id)?.notebookId === notebookId)
      .map(goalStatus)
      .filter(Boolean),
  log_reading_session: () => null,
  get_study_overview: () => overview(),
  update_menu: () => null,

  // Plugins the interface calls.
  "plugin:log|log": () => null,
  "plugin:dialog|open": () => null,
  "plugin:opener|open_url": () => null,
  "plugin:event|listen": () => {
    counter += 1;
    return counter;
  },
  "plugin:event|unlisten": () => null,
  "plugin:opener|open_path": () => null,
  "plugin:opener|reveal_item_in_dir": () => null,
  "plugin:window|set_fullscreen": () => null,
  "plugin:window|set_theme": () => null,
  "plugin:window|start_dragging": () => null,
  "plugin:window|internal_toggle_maximize": () => null,
};

export function handleCommand(cmd: string, args: Args = {}): unknown {
  const handler = handlers[cmd];
  if (!handler) {
    console.warn(`[demo] no mock for ${cmd}`, args);
    return null;
  }
  return structuredClone(handler(args));
}
