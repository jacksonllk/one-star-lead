<div align="center">
  <img src="public/one-star-lead-logo.png" alt="One Star Lead logo" width="72">
  <h1>One Star Lead</h1>
  <p><strong>Find local businesses with unhappy customers. See what they complain about and how they compare.</strong><br>
  An open source lead finder for freelancers and agencies who sell to local businesses. Free and easy to customize.</p>
  <p>
    <a href="https://one-star-lead.vercel.app">Live demo</a> ·
    <a href="#features">Features</a> ·
    <a href="#get-started">Get started</a> ·
    <a href="#build-on-it">Build on it</a>
  </p>

[![Built with context.dev](https://img.shields.io/badge/built%20with-context.dev-1b2430)](https://context.dev/?utm_source=one-star-lead&utm_medium=readme&utm_campaign=open-source)
[![MIT licence](https://img.shields.io/badge/licence-MIT-green)](LICENSE)

</div>

<!-- HERO GIF: add demo/part1.gif with /make-demo-gif, linked to the live demo. -->

Type a kind of business and a city, such as plumbers in Austin, TX. One Star Lead shows you which local businesses have the problem you fix. It compares each one with its competitors and gives you their customers' own words as proof.

## Features

- **Find businesses with unhappy customers.** See which local businesses got the most bad Google reviews in the last 3, 6, 12 or 24 months.
- **See what customers complain about.** Bad reviews are sorted into complaints such as unanswered calls, price surprises and missed arrivals, with the matching words in bold.
- **Pick the problem you fix.** Choose a complaint, and the list ranks the businesses whose customers raise it most.
- **Compare each business with its competitors.** Bad reviews, owner replies, ratings and every complaint, set against the other businesses in the same search.
- **Take your leads with you.** Export them as a CSV for your spreadsheet or outreach tool, or copy them for ChatGPT or Claude to write your messages.

## Get started

**Try it** on the [live demo](https://one-star-lead.vercel.app). Sign in with your context.dev account and search on your own credits.

**Run it on your computer.** You need Node.js 20.9 or later and an API key from [context.dev](https://context.dev/?utm_source=one-star-lead&utm_medium=readme&utm_campaign=open-source).

```bash
git clone https://github.com/jacksonllk/one-star-lead.git
cd one-star-lead
cp .env.example .env
```

Add your API key to `.env`, then start the app:

```bash
npm install
npm run dev
```

The app runs at http://localhost:3000. To try it on made-up businesses first, run `npm run dev:sample` instead. It needs no key.

### Deploy your own

One Star Lead is a standard Next.js app, so it runs on any host with Node.js 20.9 or later. Set your API key and any optional settings from [`.env.example`](.env.example), then build and start it:

```bash
npm install
npm run build
npm start
```

Searches are saved in `.data/store.json`, or in an Upstash Redis database on hosts that keep no files between requests.

## Build on it

**Change how it works.** These are plain files:

| If you want to change | Edit |
|---|---|
| Which complaints and compliments exist, and the words that find them | [`themes.json`](themes.json) |
| How a business is compared with its competitors | [`lib/compare.ts`](lib/compare.ts) |
| What "Copy for AI" gives your AI tool | [`lib/brief.ts`](lib/brief.ts) |
| The columns in the CSV export | [`lib/export.ts`](lib/export.ts) |
| How many reviews are read, and the default review range | [`lib/settings.ts`](lib/settings.ts) |
| Sorting complaints with a language model instead of words | [`lib/model.ts`](lib/model.ts) |

**Take it further.**

- Find each business's email address on its website.
- Track which businesses you contacted and who replied.
- Combine several searches, such as plumbers across five cities.
- Add an MCP server, so your AI agent can run searches itself.

## Limitations

- Reviews come from Google only.
- Very busy businesses may have more reviews than one read can reach. Your own copy reads up to 1,000 per business, and the page marks any figure that covers less than the period.
- The demo reads fewer reviews, so it offers only the last 3 and 6 months. Run your own copy for every business and up to 1,000 reviews each.
- The CSV has each business's phone, website and address, but no email address yet.
- Complaints are found by their words, so unusual wording can land in "Other complaints". Add the words to [`themes.json`](themes.json).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT. See [LICENSE](LICENSE).
