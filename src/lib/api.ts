/**
 * The frontend's only door to the backend. Commands and types are generated from the
 * Rust code (see `bindings.ts`); this module adds query keys and error helpers.
 */
export type * from "./bindings";
export { commands } from "./bindings";

export const queryKeys = {
  notebooks: ["notebooks"] as const,
  notebook: (id: string) => ["notebooks", id] as const,
  sources: (notebookId: string) => ["sources", notebookId] as const,
  source: (id: string) => ["source", id] as const,
  sourceText: (id: string) => ["source-text", id] as const,
  pages: (notebookId: string) => ["pages", notebookId] as const,
  page: (id: string) => ["page", id] as const,
  highlights: (sourceId: string) => ["highlights", "source", sourceId] as const,
  notebookHighlights: (notebookId: string) => ["highlights", "notebook", notebookId] as const,
  flashcards: (notebookId: string) => ["flashcards", notebookId] as const,
  reviewQueue: (notebookId: string | null) => ["review-queue", notebookId ?? "all"] as const,
  goals: (notebookId: string | null) => ["goals", notebookId ?? "all"] as const,
  overview: ["overview"] as const,
};

/** The device's offset from UTC in minutes (east positive), which defines "today". */
export function utcOffsetMinutes(): number {
  return -new Date().getTimezoneOffset();
}

/** A readable message from anything a command or library might throw. */
export function errorMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error) {
    const { message } = error as { message: unknown };
    if (typeof message === "string" && message) return message;
  }
  return "Something went wrong";
}

/** Parses a JSON reader location, tolerating anything malformed. */
export function parseLocation<T extends object>(location: string | null | undefined): Partial<T> {
  if (!location) return {};
  try {
    const value: unknown = JSON.parse(location);
    return value && typeof value === "object" ? (value as Partial<T>) : {};
  } catch {
    return {};
  }
}
