// Checks a deployed copy of the app answers with the expected status codes.
// Run it after every deploy: a deploy that built with no framework once returned
// 404 on every page for 12 minutes before anyone noticed.
//
// Usage: npm run smoke -- <base-url> [<path>=<status> ...]
// Example: npm run smoke -- https://my-app.vercel.app /=200 /api/search=405
// With no checks, it checks that "/" returns 200. Pick API routes that answer
// a GET without calling a paid API, such as a POST-only route (405).

const [base, ...args] = process.argv.slice(2);
if (!base) {
  console.error("Usage: npm run smoke -- <base-url> [<path>=<status> ...]");
  process.exit(2);
}

const checks = (args.length ? args : ["/=200"]).map((arg) => {
  const at = arg.lastIndexOf("=");
  return { path: arg.slice(0, at), want: Number(arg.slice(at + 1)) };
});

let failed = 0;
for (const { path, want } of checks) {
  const res = await fetch(new URL(path, base), { redirect: "manual" });
  const ok = res.status === want;
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${res.status} (expected ${want}) ${path}`);
}
process.exit(failed ? 1 : 0);
