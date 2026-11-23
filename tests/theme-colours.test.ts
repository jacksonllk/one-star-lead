import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Tailwind v4 draws nothing for bg-<name> when a colour variable has no
// --color-<name> line in @theme inline, and nothing warns. This test fails instead.
const css = readFileSync("app/globals.css", "utf8");
const theme = css.match(/@theme\s+inline\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
const outside = theme ? css.replace(theme, "") : css;

const COLOUR = /^(#|rgba?\(|hsla?\(|oklch\(|oklab\(|color-mix\()/i;
const colourVars = [
  ...new Set(
    [...outside.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)]
      .filter(([, , value]) => COLOUR.test(value.trim()))
      .map(([, name]) => name),
  ),
];
const usedInTheme = new Set([...theme.matchAll(/var\((--[\w-]+)\)/g)].map(([, name]) => name));

describe("theme colours in app/globals.css", () => {
  // Always defines one test, so the file never fails for having none.
  it("has an @theme inline block", () => {
    expect(theme).not.toBe("");
  });

  it.each(colourVars)("%s is mapped in @theme inline", (name) => {
    expect(usedInTheme.has(name)).toBe(true);
  });
});
