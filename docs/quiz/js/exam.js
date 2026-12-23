/* Rules for a timed mock exam. No DOM, no storage; callers pass the clock and randomness.
 *
 * Exam: { v: 1, kind: 'fixed' | 'random', minutes, startedAt, submittedAt: number | null,
 *         current, items: [{ deck, q }], answers: string[], grades: ('' | 'right' | 'wrong')[] }
 */
import { DECKS, EXAM_DECK_ID, findDeck } from './catalog.js';
import { MAX_ANSWER_LENGTH } from './progress.js';

export const PAPER_SIZE = 20;
export const PASS_SCORE = 60;
export const TIME_LIMITS = [60, 150];
const HISTORY_LIMIT = 10;

/* fixed: the authored mock exam. random: every subject at least once, then a free draw. */
export function drawPaper(kind, random = Math.random) {
  if (kind === 'fixed') {
    const { id, total } = findDeck(EXAM_DECK_ID);
    return Array.from({ length: total }, (_, i) => ({ deck: id, q: i + 1 }));
  }
  const pool = shuffle(
    DECKS.filter((deck) => deck.id !== EXAM_DECK_ID).flatMap((deck) =>
      Array.from({ length: deck.total }, (_, i) => ({ deck: deck.id, q: i + 1 }))
    ),
    random
  );
  const seen = new Set();
  const oneEach = pool.filter((item) => !seen.has(item.deck) && seen.add(item.deck));
  const rest = pool.filter((item) => !oneEach.includes(item));
  return shuffle([...oneEach, ...rest].slice(0, PAPER_SIZE), random);
}

function shuffle(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function createExam({ kind, minutes, now, random }) {
  const items = drawPaper(kind, random);
  return {
    v: 1,
    kind,
    minutes,
    startedAt: now,
    submittedAt: null,
    current: 0,
    items,
    answers: items.map(() => ''),
    grades: items.map(() => '')
  };
}

/* Saved data can be from another version or edited by hand. Anything unusable is dropped. */
export function readExam(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items) || !raw.items.length) return null;
  const known = raw.items.every((item) => {
    const deck = item && findDeck(item.deck);
    return deck && Number.isInteger(item.q) && item.q >= 1 && item.q <= deck.total;
  });
  if (!known || !TIME_LIMITS.includes(raw.minutes) || !Number.isFinite(raw.startedAt)) return null;
  const list = (value) => (Array.isArray(value) ? value : []);
  return {
    ...raw,
    submittedAt: Number.isFinite(raw.submittedAt) ? raw.submittedAt : null,
    current: Number.isInteger(raw.current) && raw.items[raw.current] ? raw.current : 0,
    answers: raw.items.map((_, i) => (typeof list(raw.answers)[i] === 'string' ? raw.answers[i] : '')),
    grades: raw.items.map((_, i) => (['right', 'wrong'].includes(list(raw.grades)[i]) ? raw.grades[i] : ''))
  };
}

const deadline = (exam) => exam.startedAt + exam.minutes * 60_000;

export function remainingMs(exam, now) {
  return Math.min(exam.minutes * 60_000, Math.max(0, deadline(exam) - now));
}

export function formatRemaining(ms) {
  const seconds = Math.ceil(ms / 1000);
  const pad = (n) => String(n).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return (hours ? hours + ':' + pad(minutes) : String(minutes)) + ':' + pad(seconds % 60);
}

export function writeAnswer(exam, index, text) {
  if (exam.submittedAt === null) exam.answers[index] = text.slice(0, MAX_ANSWER_LENGTH);
}

export function answeredCount(exam) {
  return exam.answers.filter((answer) => answer.trim()).length;
}

/* judge(answer, i) returns a compareAnswer result. It runs on the answers of the exam passed
 * in, so a grade always belongs to the stored answer. Matches and blanks need no judgement. */
export function submitExam(exam, now, judge) {
  if (exam.submittedAt !== null) return;
  exam.submittedAt = Math.min(now, deadline(exam));
  exam.grades = exam.answers.map((answer, i) => ({ match: 'right', empty: 'wrong' })[judge(answer, i)] || '');
}

export function examResult(exam) {
  const right = exam.grades.filter((grade) => grade === 'right').length;
  const pending = exam.grades.filter((grade) => !grade).length;
  const score = Math.round((right / exam.items.length) * 100);
  return { right, pending, total: exam.items.length, score, passed: score >= PASS_SCORE };
}

/* subjects[i] names the subject of question i. Rows keep the order of first appearance. */
export function scoreBySubject(exam, subjects) {
  const rows = new Map();
  subjects.forEach((name, i) => {
    const row = rows.get(name) || { name, right: 0, total: 0 };
    row.total++;
    if (exam.grades[i] === 'right') row.right++;
    rows.set(name, row);
  });
  return [...rows.values()];
}

/* One line per finished exam, newest first. Regrading replaces the line. */
export function recordResult(history, exam) {
  const others = history.filter((entry) => entry.startedAt !== exam.startedAt);
  const { pending, score } = examResult(exam);
  if (pending) return others;
  return [{ startedAt: exam.startedAt, submittedAt: exam.submittedAt, kind: exam.kind, score }, ...others]
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, HISTORY_LIMIT);
}
