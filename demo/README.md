# Demo

The two GIFs in the README, recorded on made-up businesses (`SAMPLE_DATA=true`), so no real business's bad reviews are shown:

- `part1.gif`: a search for plumbers in Austin, TX. Then the results: the three most common complaints, the hover cards of three businesses, and Export as CSV.
- `part2.gif`: the top business's page. Its first three figures with their hover cards. Then its first three complaints, each opened with its reviews scrolled and then closed, its top compliment, and Copy for AI.

Each is 960 × 1080, a little taller than square, at 50 frames a second. To make them again, you need Chrome and ffmpeg (`npm install --no-save ffmpeg-static` works). Start a copy on made-up data with an empty store, so the search in the GIF is the only one:

```bash
SAMPLE_DATA=true npm run dev
```

Then record and encode each part:

```bash
PART=search DEMO_URL=http://localhost:3000/ node demo/record.mjs demo/scenario.mjs demo/frames 960 1080
node demo/encode.mjs demo/frames demo/part1.gif 50

PART=business DEMO_URL=http://localhost:3000/ node demo/record.mjs demo/scenario.mjs demo/frames 960 1080
COLORS=96 node demo/encode.mjs demo/frames demo/part2.gif 50
```

- `scenario.mjs` is the demo: what to click, type and point at, for each part. Before recording, it runs the search once, so the GIF opens it at once like any repeat search.
- `record.mjs` plays it in headless Chrome, draws the cursor and saves timed frames to `demo/frames/` (git-ignored). Set `CHROME_PATH` if Chrome is not at its macOS path.
- `encode.mjs` turns the frames into a GIF with ffmpeg. `COLORS=96` keeps part 2 under 3 MB.

The recording spends no credits. It hides Next.js's dev badge, the "made-up sample data" notes and the sidebar, and shows the app's name and logo at the right of the top bar.

The cursor shapes are Lucide's `pointer`, `hand` and `grab` icons (ISC licence, https://lucide.dev).
