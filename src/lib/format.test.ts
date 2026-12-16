import { describe, expect, it } from "vitest";
import {
  dateInputToMs,
  formatBytes,
  formatInterval,
  formatMinutes,
  formatPercent,
  formatTimestamp,
  msToDateInput,
} from "./format";

describe("format", () => {
  it("formats minutes", () => {
    expect(formatMinutes(0)).toBe("0 min");
    expect(formatMinutes(45)).toBe("45 min");
    expect(formatMinutes(60)).toBe("1 h");
    expect(formatMinutes(80)).toBe("1 h 20 min");
  });

  it("formats review intervals compactly", () => {
    expect(formatInterval(30_000)).toBe("<1m");
    expect(formatInterval(10 * 60_000)).toBe("10m");
    expect(formatInterval(3 * 3_600_000)).toBe("3h");
    expect(formatInterval(4 * 86_400_000)).toBe("4d");
    expect(formatInterval(65 * 86_400_000)).toBe("2mo");
    expect(formatInterval(548 * 86_400_000)).toBe("1.5y");
  });

  it("formats media timestamps", () => {
    expect(formatTimestamp(65)).toBe("1:05");
    expect(formatTimestamp(3725)).toBe("1:02:05");
  });

  it("formats percentages and sizes", () => {
    expect(formatPercent(0.004)).toBe("<1%");
    expect(formatPercent(0.427)).toBe("42%");
    expect(formatPercent(null)).toBe("0%");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(25 * 1024 * 1024)).toBe("25 MB");
  });

  it("round-trips date inputs in local time", () => {
    const ms = dateInputToMs("2026-03-09");
    expect(ms).not.toBeNull();
    expect(msToDateInput(ms as number)).toBe("2026-03-09");
    expect(dateInputToMs("not a date")).toBeNull();
  });
});
