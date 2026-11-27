// The City box's places: suggestions while typing, and one name per place so every wording finds one saved search.
import { describe, expect, it } from "vitest";
import { indexPlaces, resolvePlace, suggestPlaces } from "@/lib/places";

// A made-up list in the format of data/places.tsv (scripts/places.mjs).
const LIST = indexPlaces(
  [
    "C\tUS\tUnited States",
    "C\tGB\tUnited Kingdom",
    "C\tDE\tGermany",
    "A\tUS.TX\tTexas",
    "A\tUS.MN\tMinnesota",
    "A\tUS.MO\tMissouri",
    "A\tUS.MA\tMassachusetts",
    "A\tGB.ENG\tEngland",
    "A\tDE.02\tBavaria",
    "P\tAustin\t\tUS\tTX\t974000\t",
    "P\tAustin\t\tUS\tMN\t24000\t",
    "P\tAustintown\t\tUS\tOH\t29000\t",
    "P\tSpringfield\t\tUS\tMO\t170000\t",
    "P\tSpringfield\t\tUS\tMA\t154000\t",
    "P\tLeeds\t\tGB\tENG\t455000\t",
    "P\tMunich\t\tDE\t02\t1260000\tMünchen,Muenchen",
    "P\tMünchenstein\tMunchenstein\tDE\t02\t12000\t",
  ].join("\n"),
);
const labels = async (q: string) => (await suggestPlaces(q, LIST)).map((p) => p.label);
const resolved = async (q: string) => {
  const r = await resolvePlace(q, LIST);
  return r.kind === "place" ? r.place.label : r.kind === "several" ? r.places.map((p) => p.label) : null;
};

describe("places", () => {
  it("suggests the biggest places first, with an exact name ahead of a bigger near one", async () => {
    expect(await labels("aus")).toEqual(["Austin, TX", "Austintown, OH", "Austin, MN"]);
    expect(await labels("austin")).toEqual(["Austin, TX", "Austin, MN", "Austintown, OH"]);
    expect(await labels("austin, m")).toEqual(["Austin, MN"]);
    expect(await labels("a")).toEqual([]);
  });

  it("names places outside the US with their region and country", async () => {
    expect(await labels("lee")).toEqual(["Leeds, England, United Kingdom"]);
  });

  it("finds other names only when typed in full", async () => {
    expect(await labels("munchen")).toEqual(["Munich, Bavaria, Germany", "Münchenstein, Bavaria, Germany"]);
    expect(await labels("munc")).toEqual(["Münchenstein, Bavaria, Germany"]);
  });

  it("turns every wording of one place into its one name", async () => {
    for (const q of ["Austin", "austin tx", "Austin, TX", "austin texas", "AUSTIN, Texas, USA", "Austin TX USA"])
      expect(await resolved(q)).toBe("Austin, TX");
    expect(await resolved("Austin, Minnesota")).toBe("Austin, MN");
    expect(await resolved("Leeds, UK")).toBe("Leeds, England, United Kingdom");
    expect(await resolved("Muenchen")).toBe("Munich, Bavaria, Germany");
  });

  it("asks which place when no place of the name is 5 times bigger than the next", async () => {
    expect(await resolved("Springfield")).toEqual(["Springfield, MO", "Springfield, MA"]);
    expect(await resolved("Springfield, MA")).toBe("Springfield, MA");
  });

  it("leaves a place that is not in the list as typed", async () => {
    expect(await resolved("Tiny Townsville")).toBeNull();
  });
});
