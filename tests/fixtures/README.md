# Test fixtures

Tests run on synthetic data only. `synthetic.ts` builds context.dev parser output from the documented shapes, with made-up businesses, reviewers, `.example` domains and 555 phone numbers.

Never commit a saved real response. Real Google Maps results hold business and reviewer details. If you save one to debug, put it in `tests/fixtures/local/`, which git ignores.

To save real responses, set `SAVE_RESPONSES=true` in `.env` and run one search with `npm run dev`. Each context.dev request is written once to `tests/fixtures/local/`, with the request beside the response. The file name starts with the parser, for example `google-maps-plumbers-in-austin-tx-<hash>.json` or `google-maps-reviews-<hash>.json`. A repeat of the same request keeps the first file. Delete a file to save that request again. The switch never runs in production.
