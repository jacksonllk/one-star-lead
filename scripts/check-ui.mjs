#!/usr/bin/env node
// Checks an app's source against the UI base rules (ui-base.md, design-styles.md "Signature details"). No browser:
// it reads the files, so it runs in well under a second and can sit in `npm run lint`.
// Usage: node scripts/check-ui.mjs [folder=app]
// A line or tag that breaks a rule on purpose carries `ui-check-ignore: <reason>` on it or on the line above. A marker
// above a tag covers the whole tag. In JSX, write it as {/* ui-check-ignore: <reason> */}.
// A file whose screens have no sidebar (a marketing page) may use window breakpoints: put
// `ui-check: no-sidebar` anywhere in it.
// Exit code 1 when any rule fails. Layout problems (overlap, wrapping) need a browser: /ui-review measures those.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.argv[2] ?? "app";
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(tsx|jsx)$/.test(name)) files.push(path);
  }
};
walk(root);

// Files that define the UI base's own patterns may use what they define.
const OWNERS = { "copy-button.tsx": true, "select.tsx": true, "local-time.tsx": true, "trend-badge.tsx": true };

// Rules on class names and styles: one line at a time.
const LINE_RULES = [
  {
    id: "font-size",
    test: (line) => /\btext-(xs|sm|base|lg|xl|[2-9]xl)\b/.test(line) || /\btext-\[\d/.test(line) || /\btext-\[clamp/.test(line) || /fontSize\s*:/.test(line),
    message: "Font size off the six-size scale. Use text-display, text-value, text-heading, text-body, text-small or text-label.",
  },
  {
    id: "font-weight",
    test: (line) => /\bfont-(thin|extralight|light|medium|bold|extrabold|black)\b/.test(line),
    message: "Two weights only: 400 (font-normal) and 600 (font-semibold).",
  },
  {
    id: "uppercase",
    test: (line) => /\buppercase\b/.test(line),
    message: "Uppercase only for readout labels and table headers: use text.head or the .label class.",
  },
  {
    id: "window-breakpoint",
    test: (line, text) => /(^|[\s"'`])(sm|lg|xl|2xl):[a-z-]/.test(line) && !text.includes("ui-check: no-sidebar"),
    message: "Window breakpoint beside a sidebar. Use container queries (@container, @xl:). md: is only for the sidebar and phone bar switch.",
  },
  {
    id: "date-format",
    test: (line) => /toLocale(Date|Time)?String\([^)]*\b(month|weekday|day)\b/.test(line),
    message: "A date written by hand. Use the app's date helper: one US format with the year, \"Nov 1, 2026\" (ui-base.md, Dates).",
  },
  {
    id: "arrow-glyph",
    test: (line) => /[▲▼↑↓]/.test(line),
    message: "Up and down arrows only for a change over time: use TrendBadge. Above or below an average is said with colour and words (ui-base.md, Arrows).",
  },
];

// Every JSX opening tag, read whole: attributes can span lines and hold arrows (=>) and nested braces.
function* tags(text) {
  const re = /<([A-Za-z][\w.]*)(?=[\s>/])/g;
  for (let m; (m = re.exec(text)); ) {
    let i = re.lastIndex, depth = 0, quote = null;
    for (; i < text.length; i++) {
      const c = text[i];
      if (quote) {
        if (c === quote && text[i - 1] !== "\\") quote = null;
      } else if (c === '"' || c === "'" || c === "`") quote = c;
      else if (c === "{") depth++;
      else if (c === "}") depth--;
      else if (c === ">" && depth === 0) break;
    }
    yield { name: m[1], attrs: text.slice(re.lastIndex, i), start: m.index, end: i + 1 };
  }
}

const CLICKABLE = new Set(["button", "a", "Link", "SoftLink"]);
const NATIVE_CONTROLS = new Set(["button", "a", "input", "select", "textarea", "label", "summary", "form", "option"]);

// Rules on elements, read from whole tags.
const TAG_RULES = [
  {
    id: "native-select",
    test: (t) => t.name === "select",
    message: "Native <select>: its options show no pointer or hover. Use the UI base's Select (select.tsx).",
  },
  {
    id: "title-tooltip",
    test: (t) => /^[a-z]/.test(t.name) && /(^|\s)title=/.test(t.attrs),
    message: "A title tooltip waits about a second. Use HoverCard, which shows at once.",
  },
  {
    id: "hand-written-button",
    test: (t) => CLICKABLE.has(t.name) && /\bbg-ink\b/.test(t.attrs) && /\btext-white\b/.test(t.attrs),
    message: "Hand-written primary button classes. Use button.primary (styles.ts).",
  },
  {
    id: "click-without-role",
    test: (t) => /^[a-z]/.test(t.name) && !NATIVE_CONTROLS.has(t.name) && /(^|\s)onClick=/.test(t.attrs) && !/(^|\s)role=/.test(t.attrs),
    message: "onClick on a plain element: no pointer, no keyboard. Use a button or a link, or give it a role.",
  },
  {
    id: "icon-on-button",
    test: (t, text) => {
      if (!CLICKABLE.has(t.name)) return false;
      const close = text.indexOf(`</${t.name}>`, t.end);
      if (close < 0) return false;
      const body = text.slice(t.end, close);
      if (!/<svg\b|<\w*Icon\b/.test(body)) return false;
      const words = body.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/\{[^{}]*\}/g, " ").replace(/<[^>]*>/g, " ");
      return /[A-Za-z]{2,}/.test(words);
    },
    message: "Icon beside a button label. Buttons are text only, except Copy (copy-button.tsx).",
  },
];

TAG_RULES.push({
  id: "progress-width",
  test: (t) => /role=["{]?["']?progressbar/.test(t.attrs) && /\bmax-w-/.test(t.attrs),
  message: "A progress bar spans the full width of its row or card (ui-base.md, Progress).",
});

const problems = [];
for (const file of files) {
  if (OWNERS[file.split("/").pop()]) continue;
  const text = readFileSync(file, "utf8");
  const lines = text.split("\n");
  const where = relative(process.cwd(), file);
  const marked = (i) => /ui-check-ignore/.test(lines[i]) || (i > 0 && /ui-check-ignore/.test(lines[i - 1]));
  // A marker just before a tag covers every line of that tag, since a comment cannot sit between its attributes.
  const covered = new Set();
  for (const tag of tags(text)) {
    const first = text.slice(0, tag.start).split("\n").length - 1;
    if (!marked(first)) continue;
    const last = text.slice(0, tag.end).split("\n").length - 1;
    for (let i = first; i <= last; i++) covered.add(i);
  }
  const ignored = (i) => marked(i) || covered.has(i);
  lines.forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line) || ignored(i)) return;
    for (const rule of LINE_RULES) if (rule.test(line, text)) problems.push(`${where}:${i + 1}  ${rule.id}  ${rule.message}`);
  });
  for (const tag of tags(text)) {
    const i = text.slice(0, tag.start).split("\n").length - 1;
    if (ignored(i)) continue;
    for (const rule of TAG_RULES) if (rule.test(tag, text)) problems.push(`${where}:${i + 1}  ${rule.id}  ${rule.message}`);
  }
}

if (problems.length) {
  console.log(problems.join("\n"));
  console.log(`\n${problems.length} UI base ${problems.length === 1 ? "problem" : "problems"} in ${files.length} files.`);
  process.exit(1);
}
console.log(`UI base check: ${files.length} files, no problems.`);
