// Demo vault: invented notes with dates relative to today, so the app has something to show on first run.
'use strict';
const fs = require('fs'), path = require('path');
const DAY = 86400000;
const pad = n => String(n).padStart(2, '0');
const iso = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const CONCEPTS = {
  learning: ['Spaced repetition', 'Active recall', 'Interleaving', 'Desirable difficulty', 'Deliberate practice', 'Feynman technique', 'Zettelkasten', 'Mental models', 'Transfer of learning', 'Chunking'],
  systems: ['Feedback loops', 'Leverage points', 'Stocks and flows', 'Emergence', 'Goodhart’s law', 'Second-order effects', 'Bottlenecks', 'Queueing theory', 'Redundancy', 'Local optimum'],
  software: ['Event sourcing', 'Idempotency', 'Backpressure', 'CRDTs', 'Content addressing', 'Property-based testing', 'Feature flags', 'Write-ahead log', 'Bloom filters', 'Local-first software'],
  design: ['Visual hierarchy', 'Affordances', 'Gestalt principles', 'Progressive disclosure', 'Optical alignment', 'Colour contrast', 'Type scale', 'Motion easing', 'Empty states', 'Information scent'],
  nature: ['Mycorrhizal networks', 'Tidal pools', 'Bird migration', 'Plate tectonics', 'Cloud types', 'Soil structure', 'Bioluminescence', 'Forest succession', 'Pollination', 'River meanders'],
};
const VIEWS = [['', 'What it is'], [' — examples', 'Examples'], [' — open questions', 'Open questions'], [' — in practice', 'In practice'], [' — sources', 'Sources']];
const PROJECTS = ['Weather station', 'Bookshelf from reclaimed wood', 'Personal website', 'Podcast on city history', 'Photo archive', 'Balcony garden', 'Language exchange', 'Home server', 'Short film', 'Trail map of the valley'];
const STEPS = ['Plan', 'Decisions', 'Log', 'Parts and costs'];
const TRAVEL = ['Lisbon', 'Kyoto', 'Dolomites', 'Reykjavik', 'Ljubljana', 'Porto', 'Tallinn', 'Lofoten', 'Seville', 'Bergen', 'Azores', 'Ghent'];
const RECIPES = ['Sourdough bread', 'Miso ramen', 'Shakshuka', 'Lentil soup', 'Pumpkin risotto', 'Cinnamon rolls', 'Green curry', 'Focaccia', 'Dumplings', 'Apple crumble', 'Kimchi', 'Tomato confit', 'Ratatouille', 'Granola'];
const IDEAS = ['A clock that shows daylight', 'Library of sounds', 'Map of quiet places', 'One-page weekly review', 'Notes as a constellation', 'Shared tool shed', 'A calendar without grids', 'Letters to the future', 'Museum of small repairs', 'Slow news digest', 'Recipe graph', 'Walks by theme', 'Desk that tidies itself', 'Reading list with an expiry date', 'Weather in one word', 'Postcards from data', 'Garden sensors', 'A radio for one song a day'];
const HEALTH = ['Sleep routine', 'Running plan', 'Mobility drills', 'Back exercises', 'Morning light', 'Water intake', 'Breathing exercises', 'Rest days', 'Swimming technique', 'Hiking checklist'];
const LINES = ['The short version fits on one card, and that is a good test of whether I understand it.', 'It works best when the first step is small enough to start today.', 'The surprising part is how often the same pattern appears in unrelated fields.', 'I keep coming back to this whenever a plan feels heavier than it should.', 'Worth comparing with the older notes before drawing a conclusion.', 'The main cost is attention, so it has to earn its place.', 'A simple drawing explained more than two pages of text.', 'Next time: write down the expectation first, then look at the result.', 'The edge cases are where the idea gets interesting.', 'Everything here is easier with a second pair of eyes.'];
const TASKS = [['Order the humidity sensor', 0], ['Review the notes on [[Feedback loops]]', 0], ['Send the draft to Mira', 1], ['Book train tickets to Ljubljana', 3], ['Sand the second shelf', 5], ['Record the intro again', 8], ['Back up the photo archive', 12], ['Renew the library card', -1], ['Plan the spring planting', 20], ['Sort the reading list', null], ['Write the about page', null]];

function notes(now) {
  const r = rng(20260101), pick = a => a[Math.floor(r() * a.length)], out = [], names = [];
  const add = (dir, name, age, tags, body) => { const later = r() < 0.35 ? Math.floor(age * r()) : age; out.push({ dir, name, age, upd: dir === 'Journal' ? age : later, tags, body }); names.push(name); };
  const text = n => Array.from({ length: n }, () => pick(LINES)).filter((x, i, a) => a.indexOf(x) === i).join(' ');
  for (const [area, list] of Object.entries(CONCEPTS)) list.forEach((c, i) => VIEWS.forEach(([suffix, h], k) => {
    const other = pick(CONCEPTS[pick(Object.keys(CONCEPTS))]);
    add('Knowledge/' + area[0].toUpperCase() + area.slice(1), c + suffix, Math.floor(20 + r() * 380), [area], `## ${h}\n${text(3)}\n\nRelated: ${k ? `[[${c}]]` : `[[${list[(i + 1) % list.length]}]]`}, [[${other}]].`);
  }));
  PROJECTS.forEach(p => { add('Projects/' + p, p, Math.floor(30 + r() * 200), ['project'], `${text(2)}\n\n${STEPS.map(s => `- [[${p} — ${s.toLowerCase()}]]`).join('\n')}\n\nDraws on [[${pick(CONCEPTS.systems)}]] and [[${pick(CONCEPTS.design)}]].`); STEPS.forEach(s => add('Projects/' + p, `${p} — ${s.toLowerCase()}`, Math.floor(1 + r() * 120), ['project'], `Part of [[${p}]].\n\n${text(3)}`)); });
  TRAVEL.forEach(t => add('Travel', t, Math.floor(15 + r() * 300), ['travel'], `${text(2)}\n\nOn the way: [[${pick(TRAVEL)}]]. To read before: [[${pick(CONCEPTS.nature)}]].`));
  RECIPES.forEach(t => add('Recipes', t, Math.floor(5 + r() * 300), ['food'], `${text(2)}\n\nGoes well with [[${pick(RECIPES)}]].`));
  IDEAS.forEach(t => add('Ideas', t, Math.floor(1 + r() * 150), ['idea'], `${text(2)}\n\nCould grow into [[${pick(PROJECTS)}]]. Inspired by [[${pick(CONCEPTS.design)}]].`));
  HEALTH.forEach(t => add('Health', t, Math.floor(5 + r() * 200), ['health'], `${text(2)}\n\nSee also [[${pick(HEALTH)}]].`));
  add('Ideas', 'Loose thought about lanterns', 6, ['idea'], text(2));
  for (let d = 0; d < 400; d++) if (d < 3 || r() < 0.62) add('Journal', iso(now - d * DAY), d, ['journal'], `Worked on [[${pick(PROJECTS)}]]. ${pick(LINES)}\n\nRead: [[${pick(names.filter(n => !/^20/.test(n)))}]].`);
  return out;
}

function create(dir, now = Date.now()) {
  const tmp = dir + '.' + process.pid + '.tmp';
  for (const n of notes(now)) {
    const d = path.join(tmp, n.dir); fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, n.name + '.md'), `---\ncreated: ${iso(now - n.age * DAY)}\nupdated: ${iso(now - n.upd * DAY)}\ntags: [${n.tags.join(', ')}]\n---\n${n.body}\n`);
  }
  fs.writeFileSync(path.join(tmp, 'Home.md'), `---\ncreated: ${iso(now - 400 * DAY)}\nupdated: ${iso(now)}\ntags: [hot]\n---\nThis is a demo folder with invented notes. Choose your own folder from the menu under the app name.\n\nStart with [[Notes as a constellation]], [[Feedback loops]] or [[Weather station]].\n`);
  fs.writeFileSync(path.join(tmp, 'Tasks.md'), `---\ncreated: ${iso(now - 90 * DAY)}\nupdated: ${iso(now)}\n---\nOpen tasks from any note show up in the app.\n\n${TASKS.map(([t, d]) => `- [ ] ${t}${d == null ? '' : ' 📅 ' + iso(now + d * DAY)}`).join('\n')}\n\nBack to [[Home]].\n`);
  try { fs.renameSync(tmp, dir); } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); if (!fs.existsSync(dir)) throw e; } // another process was faster
}
module.exports = { create, notes };
