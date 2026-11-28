// The README demos, recorded on made-up businesses (npm run dev:sample), so no real business's bad reviews are shown.
// Two parts, one GIF each:
//   PART=search    the home page: "plumbers" in "Austin, TX", then the results: the three most common complaints, a
//                  few businesses' hover cards, and Export as CSV
//   PART=business  the top business's page: three figures, its first three complaints (each opened, scrolled and
//                  closed) and its top compliment, then Copy for AI
//   PART=x         both in one, under 30 s, for posts: the search, the top complaint, one business's hover cards and
//                  page, an owner's reply, a second complaint, a compliment, then Copy for AI
// Recorded with demo/record.mjs and demo/encode.mjs (see demo/README.md). It spends no credits.
// DEMO_URL: a copy started with SAMPLE_DATA=true and an empty store, so the search is made up and nothing else shows.
const URL = (process.env.DEMO_URL ?? "http://localhost:3000/").replace(/\/$/, "");
const PART = process.env.PART ?? "search";
const SEARCH = "/search/plumbers/Austin%2C%20TX";

/** Waits in the page until `test` (a JavaScript expression) is true, up to `ms`. */
const until = (d, test, ms = 60_000) =>
  d.js(`(async () => { for (let t = 0; t < ${ms}; t += 100) { if (${test}) return true; await new Promise((r) => setTimeout(r, 100)); } return false; })()`);

/** The centre of the first element matching `selector` whose text starts with `text`. */
const at = (d, selector, text = "") =>
  d.js(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.textContent.trim().startsWith(${JSON.stringify(text)}));
    if (!el) throw new Error(${JSON.stringify(`Not found: ${selector} ${text}`)}); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);

/**
 * Readies the page for the recording. It hides Next.js's dev badge, the sample-data notes and the sidebar, and on
 * the home page the search the setup ran. On the app's pages it puts the app's name and logo, copied from the
 * hidden sidebar, at the right end of the top bar.
 */
const tidy = (d) =>
  d.js(`(() => {
    const style = document.createElement("style");
    style.textContent = 'nextjs-portal, aside[aria-label="Sidebar"], button[aria-label$="sidebar"] { display: none !important; }';
    document.head.append(style);
    const run = () => {
      for (const el of document.querySelectorAll("p, span"))
        if (/^(This copy runs on made-up sample data|Made-up sample data)/.test(el.textContent.trim())) {
          el.style.display = "none";
          const dot = el.previousElementSibling;
          if (dot && dot.textContent.trim() === "·") dot.style.display = "none";
        }
      const home = location.pathname === "/";
      for (const a of document.querySelectorAll('nav a[href^="/search/"], aside a[href^="/search/"]'))
        a.closest("li") ? (a.closest("li").style.display = home ? "none" : "") : (a.style.display = home ? "none" : "");
      const row = document.querySelector('nav[aria-label="Breadcrumb"]')?.parentElement;
      const brand = document.querySelector('aside[aria-label="Sidebar"] a[href="/"]');
      if (!home && row && brand && !row.querySelector("#demo-brand")) {
        const copy = brand.cloneNode(true);
        copy.id = "demo-brand";
        copy.style.cssText = "position: absolute; right: var(--gutter, 24px); top: 50%; transform: translateY(-50%);";
        row.style.position = "relative";
        row.append(copy);
      }
    };
    run();
    new MutationObserver(run).observe(document.body, { childList: true, subtree: true, characterData: true });
  })()`);

export default async function demo(d) {
  // Setup: run the made-up search once, so the GIF opens it at once like any repeat search, with no fake waiting.
  // The search runs through the home page form, as a visitor's would. The setup then waits until every business in
  // the first batch is read: no row still says "Checking reviews" or "In line".
  await d.goto(`${URL}/`, 2500);
  await d.js(`(() => {
    const set = (name, value) => {
      const input = document.querySelector('input[name="' + name + '"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    };
    set("business", "plumbers");
    set("city", "Austin, TX");
    document.querySelector("form").requestSubmit();
  })()`);
  await until(d, `location.pathname.startsWith("/search/")`, 20_000);
  const read = `document.querySelector("main ol a") && !document.querySelector('[aria-busy="true"]') && !/Checking reviews|In line/.test(document.querySelector("main").innerText)`;
  if (!(await until(d, read, 180_000))) throw new Error("The made-up search did not finish reading.");
  await d.wait(1500);
  if (!(await d.js(read))) throw new Error("The made-up search was still reading.");
  if (PART === "business") return business(d);
  if (PART === "x") return x(d);

  await d.goto(`${URL}/`, 2500);
  await tidy(d);
  await d.showPointer('input[name="business"]', 140, 120);
  await d.start();
  await d.wait(600);

  await search(d);

  // The three most common complaints, one after another. Each chip's hover card says how common it is, and the list
  // puts the businesses with the most of it first.
  const texts = JSON.parse(await d.js(`JSON.stringify([...document.querySelectorAll("main button")].map((b) => b.textContent.trim()))`));
  const chips = texts.filter((t) => /\d%$/.test(t)).slice(0, 3).map((t) => t.replace(/[\d.]+%$/, ""));
  for (const name of chips) {
    await d.pointAt(await at(d, "main button", name), 550);
    await d.wait(150);
    await d.click();
    await d.wait(2300);
  }

  // A few businesses in the list: their complaint, their reviews and their recent rating, each with its hover card.
  // Each row's cells with a hover card, in order: recent rating, reviews, complaint.
  const cell = (row, i) =>
    d.js(`(() => { const rows = document.querySelector("main ol a").closest("ol").children;
      const el = rows[${row}].querySelectorAll("span.cursor-pointer")[${i}];
      const r = el.getBoundingClientRect(); return { x: r.left + Math.min(r.width / 2, 60), y: r.top + r.height / 2 }; })()`);
  await d.pointAt(await cell(0, 2), 600);
  await d.wait(2000);
  await d.pointAt(await cell(1, 1), 550);
  await d.wait(2000);
  await d.pointAt(await cell(2, 0), 550);
  await d.wait(2000);

  // Export as CSV: the leads as a spreadsheet.
  await d.pointAt({ text: "Export as CSV", within: "button" }, 600);
  await d.wait(250);
  await d.click();
  await d.wait(1500);
}

/**
 * The search, kept short: "plumbers" in "Austin", then "Austin, TX" from the suggestions, then Find leads. `settle` is
 * the pause once the results show.
 */
async function search(d, settle = 1500) {
  await d.pointAt('input[name="business"]', 400);
  await d.click();
  await d.type("plumbers", 35);
  await d.pointAt('input[name="city"]', 350);
  await d.click();
  await d.type("Austin", 45);
  await until(d, `document.querySelector('[role="option"]')`, 5000);
  await d.wait(400);
  await d.pointAt(await at(d, '[role="option"]', "Austin"), 350);
  await d.click();
  await d.wait(250);
  await d.pointAt({ text: "Find leads", within: "button" }, 350);
  await d.click();
  await until(d, `location.pathname.startsWith("/search/") && document.querySelector("main ol a")`, 20_000);
  await d.wait(settle);
}

/** Helpers for a business page's complaint and compliment tables, and for smooth scrolling. */
function page(d) {
  const rowsOf = (heading) =>
    `(() => { let el = [...document.querySelectorAll("h2")].find((h) => h.textContent.trim() === ${JSON.stringify(heading)});
      while (el && !el.querySelector("button[aria-expanded]")) el = el.parentElement;
      return [...el.querySelectorAll("button[aria-expanded]")]; })()`;
  /** Smooth scroll by a script, resolved when the scroll ends. */
  const scrolled = (how) =>
    d.js(`new Promise((done) => { const before = scrollY; addEventListener("scrollend", () => done(), { once: true }); setTimeout(done, 2500);
      ${how}; requestAnimationFrame(() => requestAnimationFrame(() => { if (scrollY === before) done(); })); })`);
  /** Scrolls the row's top to `offset` px below the top of the view. */
  const rowTo = (heading, i, offset) =>
    scrolled(`window.scrollTo({ top: Math.max(0, ${rowsOf(heading)}[${i}].getBoundingClientRect().top + scrollY - ${offset}), behavior: "smooth" })`);
  const rowAt = (heading, i) =>
    d.js(`(() => { const r = ${rowsOf(heading)}[${i}].getBoundingClientRect(); return { x: r.left + 110, y: r.top + r.height / 2 }; })()`);
  const isOpen = (heading, i) => d.js(`${rowsOf(heading)}[${i}].getAttribute("aria-expanded") === "true"`);
  const press = async (heading, i) => {
    await d.pointAt(await rowAt(heading, i), 350);
    await d.wait(120);
    await d.click();
    await d.wait(450);
  };

  /** Smooth scroll inside the open row's review box, resolved when the scroll ends. */
  const boxScroll = (i, by) =>
    d.js(`new Promise((done) => { const box = ${rowsOf("Customer complaints")}[${i}].parentElement.querySelector("ol");
      if (!box || box.scrollTop + box.clientHeight >= box.scrollHeight - 1) return done(false);
      box.addEventListener("scrollend", () => done(true), { once: true }); setTimeout(() => done(true), 2500);
      box.scrollBy({ top: ${by}, behavior: "smooth" }); })`);
  const boxAt = (i) =>
    d.js(`(() => { const r = ${rowsOf("Customer complaints")}[${i}].parentElement.querySelector("ol").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  return { rowsOf, scrolled, rowTo, rowAt, isOpen, press, boxScroll, boxAt };
}

/**
 * Opens, scrolls and closes the first `count` complaints, in the page's order. The page moves down once, to the
 * table, and then stays still: each complaint's reviews scroll inside their own box, and it closes, so the next one
 * opens just below it. `steps` is how many times each box scrolls, the first one first.
 */
async function complaints(d, count, steps) {
  const { rowTo, rowAt, isOpen, press, boxScroll, boxAt } = page(d);
  await d.pointAt({ x: 600, y: 600 }, 350);
  await rowTo("Customer complaints", 0, 120);
  await d.wait(300);
  for (let i = 0; i < count; i++) {
    // The first row is open when the page loads. The others open with a click.
    if (!(await isOpen("Customer complaints", i))) await press("Customer complaints", i);
    else await d.pointAt(await rowAt("Customer complaints", i), 350);
    await d.wait(500);
    await d.pointAt(await boxAt(i), 350);
    // A box with nothing more to show does not scroll.
    for (let step = 0; step < steps[i]; step++) {
      if (!(await boxScroll(i, 190))) break;
      await d.wait(600);
    }
    await press("Customer complaints", i);
  }
}

/** Copy for AI, at the top of a business page. */
async function copyForAI(d) {
  await page(d).scrolled(`window.scrollTo({ top: 0, behavior: "smooth" })`);
  await d.wait(300);
  await d.pointAt({ text: "Copy for AI", within: "button" }, 450);
  await d.wait(150);
  await d.click();
  await d.wait(1800);
}

async function business(d) {
  await d.goto(`${URL}${SEARCH}`, 2500);
  const href = await d.js(`document.querySelector("main ol a").getAttribute("href")`);
  await d.goto(`${URL}${href}`, 3000);
  await tidy(d);
  await d.showPointer(await at(d, "main [tabindex='0']", "Bad reviews"), 160, 160);
  await d.start();
  await d.wait(500);

  // The first three figures, each with its hover card.
  for (const label of ["Bad reviews", "Owner replies", "Rating"]) {
    await d.pointAt(await at(d, "main [tabindex='0']", label), 400);
    await d.wait(1500);
  }

  // The first three complaints. The first, the biggest weakness, has the most reviews, so it scrolls longest.
  await complaints(d, 3, [3, 2, 2]);

  // The most common compliment, with its customers' words.
  const { rowTo, press } = page(d);
  await rowTo("Customer compliments", 0, 200);
  await d.wait(250);
  await press("Customer compliments", 0);
  await d.wait(1500);

  // Copy for AI: the business's facts and quotes, ready to paste into ChatGPT or Claude.
  await copyForAI(d);
}

/** Both GIFs in one, under 30 seconds, for posts on X. */
async function x(d) {
  await d.goto(`${URL}/`, 2500);
  await tidy(d);
  await d.showPointer('input[name="business"]', 140, 120);
  await d.start();
  await d.wait(500);
  await search(d, 500);

  // The most common complaint, with its chip's hover card. The list puts the businesses with the most of it first.
  const texts = JSON.parse(await d.js(`JSON.stringify([...document.querySelectorAll("main button")].map((b) => b.textContent.trim()))`));
  const chip = texts.find((t) => /\d%$/.test(t)).replace(/[\d.]+%$/, "");
  await d.pointAt(await at(d, "main button", chip), 450);
  await d.wait(100);
  await d.click();
  await d.wait(1800);

  // The top business: its complaint cell, then its reviews bar, each with its hover card. Then a click on its name.
  const row = `document.querySelector("main ol a").closest("ol").children[0]`;
  const cell = (i) =>
    d.js(`(() => { const r = ${row}.querySelectorAll("span.cursor-pointer")[${i}].getBoundingClientRect();
      return { x: r.left + Math.min(r.width / 2, 60), y: r.top + r.height / 2 }; })()`);
  await d.pointAt(await cell(2), 450);
  await d.wait(1600);
  await d.pointAt(await cell(1), 400);
  await d.wait(1600);
  const name = await d.js(`(() => { const el = [...${row}.querySelectorAll("*")].find((e) => !e.children.length && /[a-z]/i.test(e.textContent) && !/★|reviews/.test(e.textContent));
    const r = el.getBoundingClientRect(); return { x: r.left + Math.min(r.width / 2, 70), y: r.top + r.height / 2 }; })()`);
  await d.pointAt(name, 400);
  await d.wait(120);
  await d.click();
  await until(d, `document.body.innerText.includes("How they compare with competitors")`, 20_000);
  await d.wait(700);

  // Two figures, each with its hover card.
  for (const label of ["Bad reviews", "Owner replies"]) {
    await d.pointAt(await at(d, "main [tabindex='0']", label), 400);
    await d.wait(1400);
  }

  // In the complaint that opens first, an owner's reply to one review. Then that complaint closes, the one below opens,
  // and its reviews scroll a little.
  const { rowTo, press, boxScroll, boxAt } = page(d);
  await d.pointAt({ x: 600, y: 700 }, 300);
  await rowTo("Customer complaints", 0, 120);
  await d.wait(250);
  const replied = `(() => { const box = ${page(d).rowsOf("Customer complaints")}[0].parentElement.querySelector("ol");
    const tag = [...box.querySelectorAll("span")].find((e) => e.textContent.trim() === "Owner replied");
    const b = box.getBoundingClientRect(), t = tag.getBoundingClientRect();
    return { box, tag, b, t }; })()`;
  // Brings the first reply tag into the box's view with a smooth scroll, if it is below it.
  await d.js(`new Promise((done) => { const { box, b, t } = ${replied}; const by = t.bottom - b.bottom + 40;
    if (by <= 0) return done(); box.addEventListener("scrollend", () => done(), { once: true }); setTimeout(done, 2000);
    box.scrollBy({ top: by, behavior: "smooth" }); })`);
  const tag = await d.js(`(() => { const { t } = ${replied}; return { x: t.left + t.width / 2, y: t.top + t.height / 2 }; })()`);
  await d.pointAt(tag, 500);
  await d.wait(2200);
  await press("Customer complaints", 0);
  await press("Customer complaints", 1);
  await d.pointAt(await boxAt(1), 350);
  await boxScroll(1, 190);
  await d.wait(900);

  // The most common compliment, with its customers' words.
  await rowTo("Customer compliments", 0, 260);
  await d.wait(200);
  await press("Customer compliments", 0);
  await d.wait(1400);

  await copyForAI(d);
}
