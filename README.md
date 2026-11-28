<div align="center">
  <img src="public/one-star-lead-logo.png" alt="One Star Lead logo" width="72">
  <h1>One Star Lead</h1>
  <p><strong>Find local businesses with unhappy customers. See what they complain about and how they compare.</strong><br>
  An open source lead finder for freelancers and agencies who sell to local businesses. Free and easy to customize.</p>
  <p>
    <a href="https://one-star-lead.vercel.app">Live demo</a> ·
    <a href="#features">Features</a> ·
    <a href="#get-started">Get started</a> ·
    <a href="#usage">Usage</a> ·
    <a href="#build-on-it">Build on it</a>
  </p>

<p>
  <a href="https://context.dev/?utm_source=one-star-lead&utm_medium=readme&utm_campaign=open-source">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/powered-by-context-dark.png" />
      <img src=".github/assets/powered-by-context-light.png" height="44" alt="Powered by Context.dev" />
    </picture>
  </a>
</p>

[![MIT licence](https://img.shields.io/badge/licence-MIT-green)](LICENSE)

</div>

<!-- HERO GIF (/make-demo-gif, demo/part1.gif, linked to https://one-star-lead.vercel.app):
     search "plumbers" in "Austin, TX", the results list fills in, choose the "Unanswered calls" complaint,
     open the top business, hover a figure in How they compare with competitors. -->

Type a kind of business and a city, such as plumbers in Austin, TX. One Star Lead finds the local businesses with the problem you fix. You see what their customers complain about and how they compare with their competitors.

## Features

- **Find businesses with unhappy customers.** See which local businesses got the most bad Google reviews in the last 3, 6, 12 or 24 months.
- **See what customers complain about.** Bad reviews are grouped by complaint, such as unanswered calls, price surprises or missed arrivals.
- **Pick the problem you fix.** Choose a complaint, and the businesses with the most of it move to the top.
- **Compare each business with its competitors.** See how its bad reviews, owner replies and ratings compare with the other businesses in your search.
- **Take your leads with you.** Download them as a spreadsheet, or copy them into ChatGPT or Claude to help write your emails.

<!-- SECOND GIF (/make-demo-gif, demo/part2.gif, linked to https://one-star-lead.vercel.app):
     on a results page with a complaint chosen, click Export as CSV and show the file's first rows,
     then click Copy for AI and paste the brief into a chat. -->

## Get started

**Try it** on the [live demo](https://one-star-lead.vercel.app). Sign in with your context.dev account and search on your own credits.

**Run it on your computer.** You need Node.js 20.9 or later.

1. **Sign up** for a free [context.dev account](https://www.context.dev/dashboard/api-keys?utm_source=one-star-lead&utm_medium=readme&utm_campaign=open-source) and copy your API key.
2. **Get the code:**

```bash
git clone https://github.com/jacksonllk/one-star-lead.git
cd one-star-lead
cp .env.example .env
```

3. **Add your API key** to `.env`.
4. **Start the app:**

```bash
npm install
npm run dev
```

Now open http://localhost:3000 and search for leads. To try it on made-up businesses first, run `npm run dev:sample` instead. It needs no key.

### Deploy your own

Deploy to Vercel with one click:

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fjacksonllk%2Fone-star-lead&project-name=one-star-lead&env=CONTEXT_DEV_API_KEY&envDescription=Your+context.dev+API+key.&envLink=https%3A%2F%2Fwww.context.dev%2Fdashboard%2Fapi-keys%3Futm_source%3Done-star-lead%26utm_medium%3Dreadme%26utm_campaign%3Dopen-source&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22upstash%22%2C%22productSlug%22%3A%22upstash-kv%22%7D%5D)

One Star Lead is a standard Next.js app, so it also runs on any other host with Node.js 20.9 or later. Set your API key and any optional settings from [`.env.example`](.env.example), then build and start it:

```bash
npm install
npm run build
npm start
```

Searches are saved in `.data/store.json`. If your host doesn't keep files between requests, add an Upstash Redis database instead.

## Usage

**Pick the problem you fix.** On the results page, choose a complaint, such as unanswered calls. The businesses with the most of it move to the top. Open one to see how it compares with its competitors and what its customers said.

**Take your leads with you.**

| Where | Button | What you get | Best for |
|---|---|---|---|
| Results page | **Export as CSV** | One row per business, with its contact details, its main complaint compared with competitors, its ratings and up to 3 customer quotes | Spreadsheets, CRMs and outreach tools such as Clay |
| Results page | **Copy for AI** | A summary of the whole search, a table of all the leads, then the details of each one | Asking ChatGPT or Claude to help you plan outreach to many businesses |
| Business page | **Copy for AI** | The same details for that one business | Writing to one owner, or adding a note to your CRM |

## Build on it

**Change how it works.** These are plain files:

| If you want to change | Edit |
|---|---|
| The complaints and compliments the app looks for | [`themes.json`](themes.json) |
| How a business is compared with its competitors | [`lib/compare.ts`](lib/compare.ts) |
| What "Copy for AI" copies | [`lib/brief.ts`](lib/brief.ts) |
| The columns in the CSV file | [`lib/export.ts`](lib/export.ts) |
| How many reviews the app reads for each business | [`lib/settings.ts`](lib/settings.ts) |
| Using an AI model to sort complaints instead | [`lib/model.ts`](lib/model.ts) |

**Take it further.**

- Find each business's email address on its website.
- Track which businesses you contacted and who replied.
- Combine several searches, such as plumbers across five cities.
- Add an MCP server, so your AI agent can run searches itself.

## Limitations

- Reviews come from Google only.
- For very busy businesses, the app reads the newest 1,000 reviews. These may not go back over the whole period, and the page marks those figures.
- The demo reads fewer reviews, so it only offers the last 3 or 6 months. Run your own copy to read every business and up to 1,000 reviews each.
- The CSV has each business's phone, website and address, but no email address yet.
- The app finds complaints by matching words, so some reviews end up in "Other complaints". You can add more words in [`themes.json`](themes.json).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT. See [LICENSE](LICENSE).
