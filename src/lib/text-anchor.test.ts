import { describe, expect, it } from "vitest";
import { describeSelection, findQuoteRange } from "./text-anchor";

function dom(html: string): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = html;
  document.body.append(root);
  return root;
}

describe("text anchoring", () => {
  it("finds a quote across element boundaries and whitespace differences", () => {
    // pdf.js-style: one line per span, no spaces between spans.
    const root = dom("<span>The division of</span><br><span>labour is limited</span>");
    const range = findQuoteRange(root, "division of labour", "The");
    expect(range?.toString()).toBe("division oflabour");
  });

  it("uses the prefix to pick the right occurrence", () => {
    const root = dom("<p>first: the cell wall.</p><p>second: the cell wall.</p>");
    const range = findQuoteRange(root, "the cell wall", "second:");
    expect(range?.startContainer.textContent).toBe("second: the cell wall.");
  });

  it("falls back to the first occurrence and handles misses", () => {
    const root = dom("<p>alpha beta alpha</p>");
    expect(findQuoteRange(root, "alpha", "zzz")?.startOffset).toBe(0);
    expect(findQuoteRange(root, "gamma")).toBeNull();
    expect(findQuoteRange(root, "   ")).toBeNull();
  });

  it("describes a selection as quote plus compact prefix, and round-trips", () => {
    const root = dom("<p>One two three.</p><p>Four five   six seven.</p>");
    const text = root.querySelectorAll("p")[1]?.firstChild as Text;
    const range = document.createRange();
    range.setStart(text, 5);
    range.setEnd(text, 16);
    const described = describeSelection(root, range);
    expect(described).toEqual({ quote: "five six", prefix: "Onetwothree.Four" });
    const again = findQuoteRange(root, described?.quote ?? "", described?.prefix);
    expect(again?.toString()).toBe("five   six");
  });
});
