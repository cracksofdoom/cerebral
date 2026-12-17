import { describe, expect, it } from "vitest";
import { galleryPath, isImagePath } from "./images";
import { pack } from "./pack";

describe("isImagePath", () => {
  it("knows image files by extension, in any case", () => {
    expect(isImagePath("/a/Diagram.PNG")).toBe(true);
    expect(isImagePath("C:\\scans\\page 1.jpeg")).toBe(true);
    expect(isImagePath("/a/figure.svg")).toBe(true);
  });

  it("leaves other files out", () => {
    expect(isImagePath("/a/notes.pdf")).toBe(false);
    expect(isImagePath("/a/png")).toBe(false);
    expect(isImagePath("/a/archive.png.zip")).toBe(false);
  });
});

describe("galleryPath", () => {
  it("links to the gallery, or to one image in the viewer", () => {
    expect(galleryPath("nb")).toBe("/notebooks/nb/images");
    expect(galleryPath("nb", "a b")).toBe("/notebooks/nb/images?view=a%20b");
  });
});

describe("pack", () => {
  const options = { width: 460, minColumnWidth: 220, gap: 20, footer: 0 };

  it("fits as many columns as the width allows, at least two", () => {
    expect(pack([], options).columnWidth).toBe(220);
    expect(pack([], { ...options, width: 300 }).columnWidth).toBe(140);
  });

  it("puts each tile in the shortest column so far", () => {
    // Tall, short, short: the third tile goes under the short one, in column 2.
    const { tiles, height } = pack([1.5, 0.5, 0.5], options);
    expect(tiles).toEqual([
      { left: 0, top: 0, height: 330 },
      { left: 240, top: 0, height: 110 },
      { left: 240, top: 130, height: 110 },
    ]);
    expect(height).toBe(330);
  });

  it("lays out unknown shapes at 4:3 and crops extreme ones", () => {
    const { tiles } = pack([undefined, 10, 0.01], options);
    expect(tiles.map((tile) => tile.height)).toEqual([165, 440, 88]);
  });

  it("adds the footer to every tile", () => {
    expect(pack([0.5], { ...options, footer: 32 }).tiles[0]?.height).toBe(142);
  });
});
