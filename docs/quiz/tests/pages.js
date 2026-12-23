/* Reads the authored deck pages without a DOM. Test helper only. */
import { readFileSync } from 'node:fs';
import { DECKS } from '../js/catalog.js';

export const root = new URL('../', import.meta.url);
export const read = (path) => readFileSync(new URL(path, root), 'utf8');

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: '\u00a0' };

export function textOf(html) {
  return html
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(code))
    .replace(/&([a-z]+);/g, (whole, name) => ENTITIES[name] ?? whole);
}

const pick = (html, pattern) => (html.match(pattern) || [])[1] || '';

/* The same clean-up as officialAnswer() in js/questions.js */
const answerText = (html) =>
  textOf(html).split('\n').map((line) => line.replace(/^[ \t]+/, '').trimEnd()).filter(Boolean).join('\n');

export function questionsOf(deckId) {
  return read(deckId + '.html')
    .split(/(?=<div class="question-card")/)
    .slice(1)
    .map((card) => ({
      deck: deckId,
      id: pick(card, /id="([^"]+)"/),
      q: Number(pick(card, /data-q="(\d+)"/)),
      text: textOf(pick(card, /<p class="q-text">([\s\S]*?)<\/p>/)).replace(/\s+/g, ' '),
      code: textOf(pick(card, /<pre><code>([\s\S]*?)<\/code><\/pre>/)),
      answer: answerText(pick(card, /<div class="answer-value">([\s\S]*?)<\/div>/)),
      hasExplanation: /class="explanation"/.test(card)
    }));
}

export const allQuestions = () => DECKS.flatMap((deck) => questionsOf(deck.id));
