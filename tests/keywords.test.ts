import { describe, expect, it } from "vitest";
import { findMatch, labelByKeywords, normaliseText } from "@/lib/keywords";
import { countThemes, pitchTheme } from "@/lib/pitch";
import { businessTypeFor } from "@/lib/themes";
import type { Review } from "@/lib/types";

const review = (id: string, text: string, textEnglish: string | null = null): Review => ({
  id,
  rating: 1,
  isoDate: "2026-10-01T00:00:00Z",
  text,
  textEnglish,
  language: textEnglish ? "es" : "en",
  ownerReplied: false,
});

const home = businessTypeFor("plumbers").type;

describe("keyword sorting", () => {
  const reviews = [
    review("a", "They were a no-show. Waited all day and nobody called."),
    review("b", "Bill was double the quote! Hidden fees everywhere."),
    review("c", "Left 3 voicemails, never called back."),
    review("d", "The technician was RUDE and the leak came back a week later."),
    review("e", "Their van blocked my driveway."),
    review("f", "El técnico nunca llegó.", "The technician never showed up and never came."),
    review("g", "They didn’t call back after the visit."),
  ];
  const { labels, evidence } = labelByKeywords(reviews, home);

  it("labels each review with every theme whose keywords it contains", () => {
    expect(labels).toEqual({
      // "nobody called" is a complaint about calls too.
      a: ["Missed or vague arrival times", "Calls and messages go unanswered"],
      b: ["Price and billing surprises"],
      c: ["Calls and messages go unanswered"],
      d: ["Problem not fixed the first time", "Rude or pushy staff"],
      f: ["Missed or vague arrival times"],
      g: ["Calls and messages go unanswered"],
    });
  });

  it("keeps the phrase that matched, so the screen can show why a review counted", () => {
    expect(evidence.a["Missed or vague arrival times"]).toBe("no-show");
    expect(evidence.b["Price and billing surprises"]).toBe("hidden fees");
    expect(evidence.d["Rude or pushy staff"]).toBe("rude");
  });

  it("matches whole words only", () => {
    const { labels: l } = labelByKeywords([review("x", "The crude oil smell was strong"), review("y", "prudent and fast")], home);
    // "crude" contains "rude" and "prudent" contains "rude", but neither is the word "rude".
    expect(l).toEqual({});
  });

  it("matches a plural of the last word", () => {
    expect(findMatch(normaliseText("Three voicemails and nothing."), ["voicemail"])).toBe("voicemails");
  });

  it("matches number patterns", () => {
    const one = (text: string) => labelByKeywords([review("z", text)], home).labels.z ?? [];
    expect(one("We waited 2 hours for the plumber.")).toEqual([]); // waiting belongs to clinics and shops, not home services
    expect(labelByKeywords([review("z", "We waited 2 hours in the waiting area.")], businessTypeFor("dentists").type).labels.z).toEqual(["Long waits"]);
    expect(one("He showed up 3 hours late.")).toEqual(["Missed or vague arrival times"]);
    expect(one("I called them 5 times this week.")).toEqual(["Calls and messages go unanswered"]);
    expect(one("They billed us $300 more than the quote.")).toEqual(["Price and billing surprises"]);
    expect(one("The job took 6 weeks.")).toEqual(["Work took longer than promised"]);
  });

  it("does not count a keyword right after a negation", () => {
    const one = (text: string) => labelByKeywords([review("z", text)], home).labels.z ?? [];
    expect(one("No hidden fees, but the work was sloppy.")).toEqual(["Work or service quality"]);
    expect(one("The staff were not rude at all.")).toEqual([]);
    expect(one("Never overcharged before this visit.")).toEqual([]);
  });

  it("still counts a negation that is part of the keyword, and stops a negation at the sentence end", () => {
    const one = (text: string) => labelByKeywords([review("z", text)], home).labels.z ?? [];
    expect(one("They never called back.")).toEqual(["Calls and messages go unanswered"]);
    expect(one("Never again. Rude staff.")).toEqual(["Rude or pushy staff"]);
    expect(one("Not only late but rude.")).toEqual(["Rude or pushy staff"]);
  });

  it("shows the review's own words as evidence", () => {
    const { evidence: e } = labelByKeywords([review("z", "Two VOICEMAILS ignored.")], home);
    expect(e.z["Calls and messages go unanswered"]).toBe("voicemails");
    const { evidence: e2 } = labelByKeywords([review("z", "I called them six times this week.")], home);
    expect(e2.z["Calls and messages go unanswered"]).toBe("called them six times");
  });

  it("counts a review with no match as off topic", () => {
    expect(countThemes(reviews, labels, home).offTopic).toBe(1);
  });

  it("picks the pitch from the counts", () => {
    // Unanswered calls in a, c and g beat missed arrivals in a and f.
    expect(pitchTheme(countThemes(reviews, labels, home), home)!.theme.id).toBe("unreachable");
  });
});

describe("phrases found in real Other complaints (28 Nov), written here as made-up reviews", () => {
  const cases: [string, string][] = [
    ["Another company did it for half the price.", "Price and billing surprises"],
    ["The quote had a huge markup on parts.", "Price and billing surprises"],
    ["The tech didn't address the problem at all.", "Problem not fixed the first time"],
    ["He was not able to repair the faucet that day.", "Problem not fixed the first time"],
    ["The tech did not even check the heater and left.", "Work or service quality"],
    ["He showed up an hour after the window we were given.", "Missed or vague arrival times"],
    ["They could not do an estimate when they got here.", "Quotes never followed up"],
    ["He tried to sell us a whole new system.", "Pushed to buy more than needed"],
    ["Pure sales tactics from start to finish.", "Pushed to buy more than needed"],
    ["They said someone would call me to confirm and nobody called.", "Calls and messages go unanswered"],
  ];
  for (const [text, theme] of cases)
    it(`labels "${text}"`, () => {
      const { labels } = labelByKeywords([review("x", text)], home);
      expect(labels.x).toContain(theme);
    });
});
