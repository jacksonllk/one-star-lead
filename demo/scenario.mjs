// The README demos, recorded on made-up businesses (npm run dev:sample), so no real business's bad reviews are shown.
// Two parts, one GIF each:
//   PART=search    the home page: "plumbers" in "Austin, TX", then the results: the three most common complaints, a
//                  few businesses' hover cards, and Export as CSV
//   PART=business  the top business's page: three figures, its first three complaints (each opened, scrolled and
//                  closed) and its top compliment, then Copy for AI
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

  await d.goto(`${URL}/`, 2500);
  await tidy(d);
  await d.showPointer('input[name="business"]', 140, 120);
  await d.start();
  await d.wait(600);

  // The search, kept short: "plumbers" in "Austin", then "Austin, TX" from the suggestions, then Find leads.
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
  await d.wait(1500);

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

  // The first three complaints, in the page's order: open one, scroll through its customers' words, scroll back to
  // its row and close it, then the next one below. Every move is a smooth scroll, so the view never jumps.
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

  // The page moves down once, to the complaints table, and then stays still. Each complaint opens, its reviews scroll
  // inside their own box, and it closes, so the next one opens just below it.
  /** Smooth scroll inside the open row's review box, resolved when the scroll ends. */
  const boxScroll = (i, by) =>
    d.js(`new Promise((done) => { const box = ${rowsOf("Customer complaints")}[${i}].parentElement.querySelector("ol");
      if (!box || box.scrollTop + box.clientHeight >= box.scrollHeight - 1) return done(false);
      box.addEventListener("scrollend", () => done(true), { once: true }); setTimeout(() => done(true), 2500);
      box.scrollBy({ top: ${by}, behavior: "smooth" }); })`);
  const boxAt = (i) =>
    d.js(`(() => { const r = ${rowsOf("Customer complaints")}[${i}].parentElement.querySelector("ol").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await d.pointAt({ x: 600, y: 600 }, 350);
  await rowTo("Customer complaints", 0, 120);
  await d.wait(300);
  for (let i = 0; i < 3; i++) {
    // The first row is open when the page loads. The others open with a click.
    if (!(await isOpen("Customer complaints", i))) await press("Customer complaints", i);
    else await d.pointAt(await rowAt("Customer complaints", i), 350);
    await d.wait(500);
    await d.pointAt(await boxAt(i), 350);
    // The first complaint has the most reviews, so it scrolls longest. A box with nothing more to show does not.
    for (let step = 0; step < (i === 0 ? 3 : 2); step++) {
      if (!(await boxScroll(i, 190))) break;
      await d.wait(600);
    }
    await press("Customer complaints", i);
  }

  // The most common compliment, with its customers' words.
  await rowTo("Customer compliments", 0, 200);
  await d.wait(250);
  await press("Customer compliments", 0);
  await d.wait(1500);

  // Copy for AI: the business's facts and quotes, ready to paste into ChatGPT or Claude.
  await scrolled(`window.scrollTo({ top: 0, behavior: "smooth" })`);
  await d.wait(300);
  await d.pointAt({ text: "Copy for AI", within: "button" }, 450);
  await d.wait(150);
  await d.click();
  await d.wait(1800);
}
