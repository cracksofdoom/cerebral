import { describe, expect, it } from "vitest";
import {
  currentEntry,
  flattenOutline,
  type OutlineEntry,
  pageLabel,
  parsePageInput,
} from "./pdf-navigation";

const entry = (key: string, page: number | null, items: OutlineEntry[] = []): OutlineEntry => ({
  key,
  title: `Entry ${key}`,
  page,
  dest: null,
  open: false,
  items,
});

describe("parsePageInput", () => {
  const labels = ["i", "ii", "iii", "1", "2", "3"];

  it("prefers the printed label, as a syllabus would cite it", () => {
    expect(parsePageInput("2", 6, labels)).toBe(5);
    expect(parsePageInput("III", 6, labels)).toBe(3);
  });

  it("counts from the start when no label matches", () => {
    expect(parsePageInput("6", 6, labels)).toBe(6);
    expect(parsePageInput(" 4 ", 10, null)).toBe(4);
  });

  it("rejects what isn't a page", () => {
    expect(parsePageInput("", 10, null)).toBeNull();
    expect(parsePageInput("0", 10, null)).toBeNull();
    expect(parsePageInput("11", 10, null)).toBeNull();
    expect(parsePageInput("x", 10, labels)).toBeNull();
  });

  it("labels pages, falling back to the number", () => {
    expect(pageLabel(2, labels)).toBe("ii");
    expect(pageLabel(9, labels)).toBe("9");
    expect(pageLabel(3, null)).toBe("3");
  });
});

describe("currentEntry", () => {
  const outline = [
    entry("intro", 1),
    entry("ch1", 3, [entry("ch1.1", 3), entry("ch1.2", 7)]),
    entry("link", null),
    entry("ch2", 12),
  ];
  const flat = flattenOutline(outline);

  it("walks the outline in reading order", () => {
    expect(flat.map((item) => item.entry.key)).toEqual([
      "intro",
      "ch1",
      "ch1.1",
      "ch1.2",
      "link",
      "ch2",
    ]);
    expect(flat[3]?.ancestors).toEqual(["ch1"]);
  });

  it("finds the section a page belongs to", () => {
    expect(currentEntry(flat, 1)?.entry.key).toBe("intro");
    expect(currentEntry(flat, 3)?.entry.key).toBe("ch1.1");
    expect(currentEntry(flat, 9)?.entry.key).toBe("ch1.2");
    expect(currentEntry(flat, 40)?.entry.key).toBe("ch2");
  });

  it("finds nothing before the first entry", () => {
    expect(currentEntry(flattenOutline([entry("late", 5)]), 2)).toBeNull();
  });
});
