/* Rules for grades and written answers. No DOM, no storage.
 *
 * Saved shape (localStorage "eip-quiz:v1"):
 *   { v: 1, decks: { java: { "1": "right" } }, answers: { java: { "1": "ABC" } },
 *     last: { deck, q, at } | null, migrated: { sql: true } }
 * `answers` was added later; older records simply do not have it.
 */
import { DECKS, findDeck } from './catalog.js';

const GRADES = ['right', 'wrong'];
export const MAX_ANSWER_LENGTH = 2000;

const isRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

export function emptyProgress() {
  return { v: 1, decks: {}, answers: {}, last: null, migrated: {} };
}

/* Makes any parsed JSON safe to use, keeping fields this version does not know. */
export function normalizeProgress(raw) {
  if (!isRecord(raw)) return emptyProgress();
  const last = isRecord(raw.last) && findDeck(raw.last.deck) ? raw.last : null;
  return {
    ...raw,
    decks: isRecord(raw.decks) ? raw.decks : {},
    answers: isRecord(raw.answers) ? raw.answers : {},
    migrated: isRecord(raw.migrated) ? raw.migrated : {},
    last
  };
}

/* Earlier SQL and Python pages stored a "풀이 완료" checkbox per question.
 * Those count once as right, and never replace a grade given later. */
export function migrateLegacy(data, legacy) {
  for (const [deckId, checked] of Object.entries(legacy)) {
    if (data.migrated[deckId]) continue;
    data.migrated[deckId] = true;
    if (!isRecord(checked)) continue;
    for (const [q, done] of Object.entries(checked)) {
      if (done && !gradeOf(data, deckId, q)) setGrade(data, deckId, q, 'right');
    }
  }
  return data;
}

export function gradeOf(data, deckId, q) {
  const grades = data.decks[deckId];
  const grade = isRecord(grades) ? grades[q] : '';
  return GRADES.includes(grade) ? grade : '';
}

export function setGrade(data, deckId, q, grade) {
  if (!isRecord(data.decks[deckId])) data.decks[deckId] = {};
  if (GRADES.includes(grade)) data.decks[deckId][q] = grade;
  else delete data.decks[deckId][q];
}

export function answerOf(data, deckId, q) {
  const answers = data.answers[deckId];
  const answer = isRecord(answers) ? answers[q] : '';
  return typeof answer === 'string' ? answer : '';
}

export function setAnswer(data, deckId, q, text) {
  if (!isRecord(data.answers[deckId])) data.answers[deckId] = {};
  if (text.trim()) data.answers[deckId][q] = text.slice(0, MAX_ANSWER_LENGTH);
  else delete data.answers[deckId][q];
}

export function clearDeck(data, deckId) {
  delete data.decks[deckId];
  delete data.answers[deckId];
}

export function deckStats(data, deck) {
  let right = 0;
  let wrong = 0;
  let written = 0;
  for (let q = 1; q <= deck.total; q++) {
    const grade = gradeOf(data, deck.id, q);
    if (grade === 'right') right++;
    if (grade === 'wrong') wrong++;
    if (answerOf(data, deck.id, q)) written++;
  }
  return { right, wrong, written, graded: right + wrong, total: deck.total };
}

export function firstOpen(data, deck) {
  for (let q = 1; q <= deck.total; q++) if (!gradeOf(data, deck.id, q)) return q;
  return null;
}

/* Every question marked wrong, in deck order. */
export function wrongQuestions(data) {
  const list = [];
  for (const deck of DECKS) {
    for (let q = 1; q <= deck.total; q++) {
      if (gradeOf(data, deck.id, q) === 'wrong') list.push({ deck: deck.id, q });
    }
  }
  return list;
}

/* The subject to offer after this one: the next in order that still has open questions. */
export function nextTarget(data, deckId) {
  const at = DECKS.findIndex((deck) => deck.id === deckId);
  for (const deck of [...DECKS.slice(at + 1), ...DECKS.slice(0, at)]) {
    const q = firstOpen(data, deck);
    if (q) return { deck, q };
  }
  return null;
}

/* Where "이어서 풀기" goes: the last deck if it has open questions, else the first deck that does. */
export function resumeTarget(data) {
  const lastDeck = data.last ? findDeck(data.last.deck) : null;
  for (const deck of lastDeck ? [lastDeck, ...DECKS] : DECKS) {
    const q = firstOpen(data, deck);
    if (q) return { deck, q };
  }
  return null;
}
