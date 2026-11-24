/** The open source repo. The footer links to it on every page. */
export const REPO_URL = "https://github.com/jacksonllk/one-star-lead";

/** Where a context.dev link sits in the app, so its visits trace to this project. */
export type LinkSpot = "footer" | "key_step";

/** A link to context.dev tagged with this project and the spot it sits in. No visitor data goes in it. */
export function contextDevLink(spot: LinkSpot): string {
  return `https://context.dev/?utm_source=one-star-lead&utm_medium=${spot}&utm_campaign=open-source`;
}

/** The address of a search's results page. */
export function resultsPath(business: string, city: string): string {
  return `/s/${encodeURIComponent(business.trim())}/${encodeURIComponent(city.trim())}`;
}
