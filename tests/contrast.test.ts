// Every text color passes WCAG AA (4.5:1) on what it sits on, light and dark.
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const colors = Object.fromEntries(
  [...css.matchAll(/--([\w-]+): light-dark\((#\w{6}), (#\w{6})\);/g)].map((m) => [m[1], [m[2], m[3]]])
);

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const pairs = [
  ...["foreground", "muted-foreground", "primary", "positive", "warning", "destructive"].flatMap((text) =>
    ["background", "card", "muted"].map((bg) => [text, bg])
  ),
  ["primary-foreground", "primary"],
  ["warning", "warning-bg"],
];

test.each(pairs)("%s on %s", (text, bg) => {
  for (const mode of [0, 1]) expect(ratio(colors[text][mode], colors[bg][mode])).toBeGreaterThanOrEqual(4.5);
});
