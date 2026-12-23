import test from 'node:test';
import assert from 'node:assert/strict';
import {
  answeredCount, createExam, drawPaper, examResult, formatRemaining, readExam, recordResult, remainingMs,
  scoreBySubject, submitExam, writeAnswer
} from '../js/exam.js';

const MINUTE = 60_000;
const start = (options = {}) => createExam({ kind: 'fixed', minutes: 60, now: 1000, ...options });

test('the fixed paper is the authored mock exam in order', () => {
  assert.deepEqual(drawPaper('fixed').map((item) => item.q), Array.from({ length: 20 }, (_, i) => i + 1));
});

test('a random paper has 20 different questions and every subject', () => {
  for (const random of [Math.random, () => 0, () => 0.999999]) {
    const paper = drawPaper('random', random);
    assert.equal(new Set(paper.map((item) => item.deck + item.q)).size, 20);
    assert.equal(new Set(paper.map((item) => item.deck)).size, 11);
    assert.ok(paper.every((item) => item.deck !== 'integration'));
  }
});

test('the clock runs from the start time and never goes outside its range', () => {
  const exam = start();
  assert.equal(remainingMs(exam, 1000 + MINUTE), 59 * MINUTE);
  assert.equal(remainingMs(exam, 1000 + 999 * MINUTE), 0);
  assert.equal(remainingMs(exam, -5 * MINUTE), 60 * MINUTE);
  assert.equal(formatRemaining(150 * MINUTE), '2:30:00');
  assert.equal(formatRemaining(9 * MINUTE + 5000), '9:05');
  assert.equal(formatRemaining(0), '0:00');
});

test('submitting grades only certain answers and locks the paper', () => {
  const exam = start();
  writeAnswer(exam, 0, 'A');
  assert.equal(answeredCount(exam), 1);
  const verdicts = exam.items.map((_, i) => ['match', 'differs', 'close'][i] || 'empty');
  submitExam(exam, 1000 + 999 * MINUTE, (_, i) => verdicts[i]);
  assert.equal(exam.submittedAt, 1000 + 60 * MINUTE);
  assert.deepEqual(exam.grades.slice(0, 4), ['right', '', '', 'wrong']);
  writeAnswer(exam, 0, 'changed');
  assert.equal(exam.answers[0], 'A');
  submitExam(exam, 1000, () => 'match');
  assert.equal(exam.grades[3], 'wrong');
  assert.equal(examResult(exam).pending, 2);
});

test('grades come from the answers of the exam that is submitted', () => {
  const shownInThisTab = start();
  const stored = start();
  writeAnswer(stored, 3, '4'); /* written in another tab */
  submitExam(stored, 2000, (answer) => (answer === '4' ? 'match' : 'empty'));
  assert.equal(shownInThisTab.answers[3], '');
  assert.equal(stored.grades[3], 'right');
  assert.equal(stored.grades[0], 'wrong');
});

test('60 points passes, 55 does not, and subjects add up', () => {
  const exam = start();
  exam.submittedAt = 2000;
  exam.grades = exam.items.map((_, i) => (i < 12 ? 'right' : 'wrong'));
  assert.deepEqual(examResult(exam), { right: 12, pending: 0, total: 20, score: 60, passed: true });
  exam.grades[0] = 'wrong';
  assert.equal(examResult(exam).passed, false);
  const rows = scoreBySubject(exam, exam.items.map((_, i) => (i % 2 ? 'C' : 'Java')));
  assert.deepEqual(rows, [{ name: 'Java', right: 5, total: 10 }, { name: 'C', right: 6, total: 10 }]);
});

test('history keeps one line per finished exam', () => {
  const exam = start();
  exam.submittedAt = 2000;
  assert.deepEqual(recordResult([], exam), []);
  exam.grades = exam.items.map(() => 'right');
  let history = recordResult([], exam);
  exam.grades[0] = 'wrong';
  history = recordResult(history, exam);
  assert.deepEqual(history.map((entry) => entry.score), [95]);
  for (let i = 1; i < 15; i++) history = recordResult(history, { ...exam, startedAt: 1000 + i });
  assert.equal(history.length, 10);
  assert.equal(history[0].startedAt, 1014);
});

test('saved exams survive a round trip, unusable ones are dropped', () => {
  const exam = start({ kind: 'random' });
  assert.deepEqual(readExam(JSON.parse(JSON.stringify(exam))), exam);
  for (const raw of [null, {}, { items: [] }, { ...exam, items: [{ deck: 'gone', q: 1 }] }, { ...exam, items: [{ deck: 'java', q: 11 }] },
    { ...exam, minutes: 'x' }, { ...exam, startedAt: null }]) assert.equal(readExam(raw), null);
  const repaired = readExam({ ...exam, answers: null, grades: ['oops'], current: 99 });
  assert.deepEqual([repaired.answers.length, repaired.grades[0], repaired.current], [20, '', 0]);
});
