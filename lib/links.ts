/** The open source repo. The footer links to it on every page. */
export const REPO_URL = "https://github.com/jacksonllk/one-star-lead";

/** Where a context.dev link sits in the app, so its visits trace to this project. */
export type LinkSpot = "footer" | "key_step";

/** A link to context.dev tagged with this project and the spot it sits in. No visitor data goes in it. */
export function contextDevLink(spot: LinkSpot): string {
  return `https://context.dev/?utm_source=one-star-lead&utm_medium=${spot}&utm_campaign=open-source`;
}

/**
 * A business on Google Maps, by its place ID. Google's Maps URLs format needs no key ("You don't need a Google API key
 * to use Maps URLs", developers.google.com/maps/documentation/urls). The name is used only if the ID is not found.
 */
export function mapsLink(b: { name: string; placeId: string }): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.name)}&query_place_id=${encodeURIComponent(b.placeId)}`;
}

/** The address of a search's results page: /search/{business}/{city}. Business n adds /{n}. */
export function resultsPath(business: string, city: string): string {
  return `/search/${encodeURIComponent(business.trim())}/${encodeURIComponent(city.trim())}`;
}

/** The search a results or business page address shows, or null for any other page. */
export function searchFromPath(
  pathname: string,
): { business: string; city: string } | null {
  const [, root, business, city] = pathname.split("/");
  if (root !== "search" || !business || !city) return null;
  try {
    return {
      business: decodeURIComponent(business),
      city: decodeURIComponent(city),
    };
  } catch {
    return null;
  }
}
