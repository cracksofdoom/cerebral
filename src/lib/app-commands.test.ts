import { describe, expect, it } from "vitest";
import menuSource from "../../src-tauri/src/menu.rs?raw";
import { APP_COMMANDS, dispatchCommand, isAppCommand } from "./app-commands";

describe("app commands", () => {
  it("match the macOS menu bar item for item", () => {
    const menuIds = [...menuSource.matchAll(/\bcommand\("([a-z-]+)", "/g)].map((match) => match[1]);
    expect([...menuIds].sort()).toEqual([...APP_COMMANDS].sort());
  });

  it("recognises only known ids", () => {
    expect(isAppCommand("toggle-sidebar")).toBe(true);
    expect(isAppCommand("help-website")).toBe(false);
    expect(isAppCommand(42)).toBe(false);
  });

  it("report when nothing handles a command", () => {
    expect(dispatchCommand("new-note")).toBe(false);
  });
});
