# Changelog

## v0.1.0 (28 Nov 2026)

First public release.

- **Search.** Type a kind of business and a city. The City box suggests places worldwide as you type. A search you ran before opens again without a new lookup.
- **Businesses in batches.** The app reads the newest Google reviews of the first 20 businesses with 10 to 3,000 reviews. "Check 20 more" reads the next ones, and you can change the review range.
- **Periods.** See the last 3, 6, 12 or 24 months. The public demo offers 3 and 6.
- **Complaints.** Bad reviews are grouped by complaint, such as unanswered calls or price surprises. Choose a complaint, and the businesses with the most of it move to the top. The complaints and the words that find them are in `themes.json`.
- **Business page.** See how a business's bad reviews, owner replies and ratings compare with its competitors in the same search. Its complaints and compliments show with its customers' own words.
- **Export as CSV.** One row per business, with its contact details, its main complaint compared with competitors, its ratings and up to 3 customer quotes.
- **Copy for AI.** Copy a whole search, or one business, as text ready to paste into ChatGPT or Claude.
- **Sign in with context.dev.** With `CONTEXT_SIGN_IN=true`, each visitor searches on their own account. Their searches are deleted after 30 days.
- **Made-up sample data.** `npm run dev:sample` runs the app on invented businesses, with no key.
- **Storage.** Searches are saved to a local file by default, or to Upstash Redis.
