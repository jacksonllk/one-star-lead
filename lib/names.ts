/**
 * Keeps staff names off screen. Reviews often name the employee who did the job ("Mike was on time"). Quotes on the
 * business and results pages skip any sentence that seems to name a person. Business and city names are allowed.
 */

/** The words of the business and city names, lower case, which may appear capitalised in a quote. */
export function allowedNames(names: string[]): Set<string> {
  return new Set(names.flatMap((n) => n.toLowerCase().split(/[^a-z0-9']+/)).filter(Boolean));
}

/**
 * Words that may start with a capital letter mid-sentence without naming a person.
 * Anything else capitalised after the first word, such as "Mike" in "Mike was great", drops the quote.
 */
const SAFE_CAPITALS = new Set([
  "I", "I'm", "I've", "I'll", "I'd", "OK", "AC", "HVAC", "A/C", "Google", "Yelp", "USA", "US",
  "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
  "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December",
]);

/** Common first words of a sentence that are not names. A name opening a sentence ("Mike was great") is caught by the verb after it. */
const OPENERS = new Set(
  ("he she they we i it you the this that these those our my their his her its your everyone everybody everything " +
    "customers workers installers owners service work job staff team crew tech techs technician technicians plumber plumbers company business owner " +
    "price prices pricing quote communication customer overall very great excellent amazing awesome fantastic " +
    "highly super extremely really so they've we've he's she's it's there here what when after before once " +
    "both all each every one two three everything's guys folks people appointment scheduling installation repair")
    .split(" "),
);

/** Verbs that follow a person's name at the start of a sentence: "Mike was", "Felix did", and in owner replies "Mike will". */
const PERSON_VERB = /^(was|is|did|does|came|comes|got|gets|showed|arrived|made|makes|fixed|fixes|explained|explains|went|took|helped|helps|answered|knew|knows|has|had|and|replaced|installed|diagnosed|worked|works|kept|walked|cleaned|found|called|responded|will|would|can|could|reached|contacted|spoke|apologized|apologizes|tried|wanted)$/i;

/**
 * True when a quote seems to name a person: a capitalised word after the first that is not in SAFE_CAPITALS and not
 * part of the business or city name, or a first word that is followed by a verb like "was" and is not a common opener.
 * It is a rough rule that drops some harmless quotes to keep staff names off screen.
 */
export function namesSomeone(quote: string, allowed: Set<string>): boolean {
  const words = quote
    .replace(/[…"“”()]/g, " ")
    .split(/\s+/)
    .map((raw) => raw.replace(/^[^A-Za-z]+|[^A-Za-z'/]+$/g, ""))
    .filter(Boolean);
  const named = (w: string) => /^[A-Z][a-z]/.test(w) && !SAFE_CAPITALS.has(w) && !allowed.has(w.toLowerCase());
  const [first, second] = words;
  // "Mike was", "Andrew from", or a first name and an initial ("Jason O").
  const personNext = (w = "") => PERSON_VERB.test(w) || w === "from" || /^[A-Z]$/.test(w);
  // Words with an ending names rarely have ("Booking kept failing") are never read as a name.
  const commonWord = (w: string) => OPENERS.has(w.toLowerCase()) || /(ing|tion|sion|ment|ness)$/.test(w);
  if (first && second && named(first) && !commonWord(first) && personNext(second)) return true;
  return words.slice(1).some(named);
}
