import { suggestPlaces, type Place } from "@/lib/places";

export type PlacesAnswer = { places: Place[] };

/**
 * GET /api/places?q=aus: up to 6 places for the City box, from the app's own city list. No API call and no key:
 * nothing typed here leaves the server.
 */
export async function GET(request: Request): Promise<Response> {
  const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 80);
  const answer: PlacesAnswer = { places: await suggestPlaces(q) };
  return Response.json(answer, {
    // The list changes only when the app is rebuilt, so the browser may reuse an answer for a day.
    headers: { "cache-control": "public, max-age=86400" },
  });
}
