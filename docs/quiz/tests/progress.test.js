import test from 'node:test';
import assert from 'node:assert/strict';
import { DECKS, findDeck } from '../js/catalog.js';
import {
  answerOf, clearDeck, deckStats, emptyProgress, firstOpen, gradeOf, migrateLegacy, normalizeProgress,
  resumeTarget, nextTarget, setAnswer, setGrade, wrongQuestions
} from '../js/progress.js';

test('a record saved before written answers existed still loads', () => {
  const saved = { v: 1, decks: { java: { 1: 'right', 2: 'wrong' } }, last: { deck: 'java', q: 2, at: 1 }, migrated: { sql: true, python: true } };
  const data = normalizeProgress(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(deckStats(data, findDeck('java')), { right: 1, wrong: 1, written: 0, graded: 2, total: 10 });
  assert.deepEqual(data.last, saved.last);
  assert.deepEqual(data.migrated, saved.migrated);
});

test('damaged records become usable', () => {
  for (const raw of [null, 3, 'x', [], {}, { decks: [], answers: 1, last: 'java', migrated: null }]) {
    const data = normalizeProgress(raw);
    setGrade(data, 'java', 1, 'right');
    assert.equal(gradeOf(data, 'java', 1), 'right');
  }
  const odd = normalizeProgress({ decks: { java: { 1: 'maybe', 2: 7 }, sql: 'x' }, answers: { java: { 1: 9 } }, last: { deck: 'gone' } });
  assert.equal(deckStats(odd, findDeck('java')).graded, 0);
  assert.equal(answerOf(odd, 'java', 1), '');
  assert.equal(odd.last, null);
  setGrade(odd, 'sql', 1, 'wrong');
  assert.equal(gradeOf(odd, 'sql', 1), 'wrong');
});

test('the old 풀이 완료 checkboxes migrate once and keep later grades', () => {
  const data = emptyProgress();
  setGrade(data, 'sql', 2, 'wrong');
  migrateLegacy(data, { sql: { 1: true, 2: true, 3: false }, python: null });
  assert.equal(gradeOf(data, 'sql', 1), 'right');
  assert.equal(gradeOf(data, 'sql', 2), 'wrong');
  assert.equal(gradeOf(data, 'sql', 3), '');
  setGrade(data, 'sql', 1, '');
  migrateLegacy(data, { sql: { 1: true }, python: { 1: true } });
  assert.equal(gradeOf(data, 'sql', 1), '');
  assert.equal(gradeOf(data, 'python', 1), '');
});

test('clearing a deck removes grades and answers of that deck only', () => {
  const data = emptyProgress();
  setGrade(data, 'java', 1, 'right');
  setAnswer(data, 'java', 1, 'x');
  setAnswer(data, 'c', 1, 'y');
  clearDeck(data, 'java');
  assert.equal(gradeOf(data, 'java', 1) + answerOf(data, 'java', 1), '');
  assert.equal(answerOf(data, 'c', 1), 'y');
  setAnswer(data, 'c', 1, '  ');
  assert.equal(answerOf(data, 'c', 1), '');
});

test('resume prefers the last deck, then the first open one', () => {
  const data = emptyProgress();
  assert.equal(resumeTarget(data).deck.id, 'java');
  data.last = { deck: 'os', q: 1, at: 1 };
  setGrade(data, 'os', 1, 'right');
  assert.deepEqual([resumeTarget(data).deck.id, resumeTarget(data).q], ['os', 2]);
  for (let q = 1; q <= 10; q++) setGrade(data, 'os', q, 'wrong');
  assert.equal(firstOpen(data, findDeck('os')), null);
  assert.equal(resumeTarget(data).deck.id, 'java');
  assert.equal(wrongQuestions(data).length, 10);
});

test('the next subject is the following one with open questions, and none when all are done', () => {
  const data = emptyProgress();
  assert.deepEqual([nextTarget(data, 'sql').deck.id, nextTarget(data, 'sql').q], ['db', 1]);
  for (let q = 1; q <= 10; q++) setGrade(data, 'db', q, 'right');
  setGrade(data, 'network', 1, 'wrong');
  assert.deepEqual([nextTarget(data, 'sql').deck.id, nextTarget(data, 'sql').q], ['network', 2]);
  assert.equal(nextTarget(data, 'integration').deck.id, 'java');
  for (const deck of DECKS) for (let q = 1; q <= deck.total; q++) setGrade(data, deck.id, q, 'right');
  assert.equal(nextTarget(data, 'sql'), null);
});
