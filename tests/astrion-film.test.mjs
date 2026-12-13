import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const read = path => readFileSync(resolve(root, path), "utf8");
const template = read("astrion-film/src/index.template.html");
const built = read("astrion-film/astrion-capabilities-film.html");
const film = read("astrion-film/src/film.js");
const player = read("astrion-film/src/player.js");
const text = html => html.replace(/<sup>.*?<\/sup>/g, "").replace(/<br>/g, " ").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

test("the film's headlines carry no closing period, and its sentences keep theirs", () => {
  const headlines = [...template.matchAll(/<h[12] class="hl[^"]*" id="[^"]+">(.*?)<\/h[12]>/g)].map(match => match[1]);
  const sentences = [...template.matchAll(/<p class="sup[^"]*" id="[^"]+">(.*?)<\/p>/g)].map(match => match[1]);
  assert.equal(headlines.length, 17);
  assert.equal(sentences.length, 6);
  for (const headline of headlines) {
    assert.doesNotMatch(text(headline), /\./, `"${text(headline)}" carries a period`);
    assert.ok(built.includes(headline), `the built film shows "${text(headline)}" as the source has it. Run node astrion-film/build.mjs`);
  }
  for (const sentence of sentences) assert.match(text(sentence), /\.$/, `"${text(sentence)}" is a sentence and ends with a period`);
  assert.match(template, /Defend this world<br>Build the next<sup>&trade;<\/sup>/);
});

test("the film waits for every typeface it declares before it measures its layout", () => {
  // A width given as a percentage is not valid in the `font` shorthand that document.fonts.load takes. The browser
  // rejects the whole request, and the film then lays its text out with the metrics of a fallback face.
  for (const source of [film, built]) {
    assert.doesNotMatch(source, /fonts\.load\(\s*['"`][^'"`]*%/, "a typeface is asked for by a shorthand that holds a percentage");
    assert.match(source, /\[\.\.\.document\.fonts\]\.map\(f => f\.load\(\)/, "each declared face is asked for by its own record");
  }
  // A face that still arrives late is measured again.
  for (const source of [player, built]) assert.match(source, /document\.fonts\.addEventListener\('loadingdone', relayout\)/);
});
