// Builds data/places.tsv, the city list behind the City box's suggestions, from GeoNames (CC BY 4.0).
// Run with: npm run places. It downloads about 11 MB from download.geonames.org and writes about 6 MB.
// Every town of more than 1,000 people worldwide (about 170,000), with its state or region and country. Cities of
// 100,000 or more also keep their other names in Latin letters, so "Munchen" finds Munich and "New York" New York City.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";

const BASE = "https://download.geonames.org/export/dump/";
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "places.tsv");

async function download(name) {
  const response = await fetch(BASE + name, { headers: { "user-agent": "one-star-lead places script" } });
  if (!response.ok) throw new Error(`${name}: status ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

/** The one file inside a GeoNames zip, read from the zip's central directory. */
function unzipOne(zip) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const central = zip.readUInt32LE(end + 16);
  const method = zip.readUInt16LE(central + 10);
  const size = zip.readUInt32LE(central + 20);
  const local = zip.readUInt32LE(central + 42);
  const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
  const data = zip.subarray(start, start + size);
  return (method === 8 ? inflateRawSync(data) : data).toString("utf8");
}

const LATIN = /^[\p{Script=Latin}\s'.-]+$/u;
const rows = (text) => text.split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split("\t"));

const [cities, admin1, countries] = await Promise.all([
  download("cities1000.zip").then(unzipOne),
  download("admin1CodesASCII.txt").then((b) => b.toString("utf8")),
  download("countryInfo.txt").then((b) => b.toString("utf8")),
]);

const out = [
  "# Places for the City box's suggestions, built by scripts/places.mjs.",
  "# data/places.tsv is a selection of GeoNames data (https://www.geonames.org), licensed under CC BY 4.0",
  "# (https://creativecommons.org/licenses/by/4.0/). GeoNames provides it as is, without warranty.",
  "# C: country code, name. A: country.region code, region name. P: name, ASCII name if different, country code,",
  "# region code, population, other names (cities of 100,000 or more).",
];
for (const r of rows(countries)) out.push(["C", r[0], r[4]].join("\t"));
for (const r of rows(admin1)) out.push(["A", r[0], r[1]].join("\t"));
let places = 0;
for (const r of rows(cities)) {
  // geoname columns: 1 name, 2 ASCII name, 3 other names, 8 country code, 10 admin1 code, 14 population.
  const others =
    Number(r[14]) >= 100_000
      ? [...new Set(r[3].split(",").filter((n) => n && n !== r[1] && n !== r[2] && LATIN.test(n)))].join(",")
      : "";
  out.push(["P", r[1], r[2] === r[1] ? "" : r[2], r[8], r[10], r[14], others].join("\t"));
  places++;
}
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, out.join("\n") + "\n");
console.log(`Wrote ${places} places to data/places.tsv`);
