/* Runs the real exam page module on a minimal stand-in for the DOM, with another tab played
 * by a localStorage write and a storage event. Layout and scrolling need a browser. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';

class FakeNode {
  constructor() {
    this.children = [];
    this.parts = new Map();
    this.attributes = {};
    this.dataset = {};
    this.listeners = {};
    this.classList = { add() {}, toggle() {} };
    this.textContent = '';
  }
  /* the created node with that class or id, otherwise a stable stand-in per selector */
  querySelector(selector) {
    const created = this.find((node) =>
      selector === '.' + node.attributes.class || selector === '#' + node.attributes.id);
    if (created) return created;
    if (!this.parts.has(selector)) this.parts.set(selector, new FakeNode());
    return this.parts.get(selector);
  }
  find(matches) {
    for (const child of [...this.children, ...this.parts.values()]) {
      if (!(child instanceof FakeNode)) continue;
      const found = matches(child) ? child : child.find(matches);
      if (found) return found;
    }
    return null;
  }
  querySelectorAll() { return []; }
  append(...nodes) { this.children.push(...nodes); }
  prepend(...nodes) { this.children.unshift(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  cloneNode() { return new FakeNode(); }
  setAttribute(name, value) { this.attributes[name] = value; }
  removeAttribute(name) { delete this.attributes[name]; }
  toggleAttribute(name, on) { if (on) this.attributes[name] = ''; else delete this.attributes[name]; }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  scrollIntoView() {}
  focus() {}
}

const stored = new Map();
const page = new FakeNode();
let scrolls = 0;
Object.assign(page, {
  body: new FakeNode(),
  createElement: () => new FakeNode(),
  createElementNS: () => new FakeNode(),
  importNode: (node) => node
});
Object.assign(globalThis, {
  document: page,
  window: Object.assign(new FakeNode(), {
    localStorage: { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) },
    scrollTo: () => { scrolls++; },
    confirm: () => true
  }),
  fetch: async () => ({ ok: true, text: async () => '' }),
  DOMParser: class { parseFromString() { return { getElementById: () => new FakeNode() }; } }
});

const { EXAM_KEY, loadExams, updateExams } = await import('../js/storage.js');
const { createExam, submitExam, writeAnswer } = await import('../js/exam.js');
const { initExamPage } = await import('../js/pages/exam.js');

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));
const stage = page.querySelector('[data-exam-stage]');
const strip = page.querySelector('[data-exam-strip]');
const heading = () => stage.querySelector('.q-num').textContent;
const field = () => stage.querySelector('.answer-input');
async function otherTab(change) {
  updateExams(change);
  window.listeners.storage({ key: EXAM_KEY });
  await settle();
}

updateExams((data) => { data.exam = createExam({ kind: 'fixed', minutes: 60, now: Date.now() }); });
initExamPage();
await settle();
after(() => otherTab((data) => { data.exam = null; })); /* stops the clock */

test('a tab keeps its question and scroll position while another tab moves and types', async () => {
  strip.children[8].listeners.click();
  assert.equal(heading(), '문제 9');
  const before = { card: stage.children[0], scrolls };
  await otherTab(({ exam }) => { exam.current = 1; writeAnswer(exam, 1, 'x'); });
  assert.equal(heading(), '문제 9');
  assert.equal(stage.children[0], before.card, 'the question was rebuilt');
  assert.equal(scrolls, before.scrolls, 'the page scrolled');
  assert.equal(page.querySelector('[data-exam-answered]').textContent, '답안 1 / 20');
});

test('an answer written to the shown question in another tab appears here', async () => {
  await otherTab(({ exam }) => writeAnswer(exam, 8, 'from the other tab'));
  assert.equal(field().value, 'from the other tab');
  field().value = 'from this tab';
  field().listeners.input();
  assert.deepEqual([1, 8].map((i) => loadExams().exam.answers[i]), ['x', 'from this tab']);
});

test('an exam quit, replaced or submitted in another tab is not kept open here', async () => {
  await otherTab((data) => { data.exam = null; });
  assert.equal(page.body.dataset.examState, 'start');
  const next = createExam({ kind: 'fixed', minutes: 150, now: Date.now() + 1 });
  await otherTab((data) => { data.exam = { ...next, current: 4 }; });
  assert.equal(heading(), '문제 5');
  await otherTab(({ exam }) => submitExam(exam, Date.now(), () => 'empty'));
  assert.equal(page.body.dataset.examState, 'result');
});

test('a grade given in another tab keeps the result cards and the scroll position', async () => {
  const cards = page.querySelector('[data-exam-cards]').children;
  const opened = cards[11].querySelector('details');
  opened.open = true;
  const before = scrolls;
  await otherTab(({ exam }) => { exam.grades[2] = 'right'; });
  assert.equal(page.querySelector('[data-exam-cards]').children[11], cards[11], 'the result was rebuilt');
  assert.equal(opened.open, true);
  assert.equal(scrolls, before, 'the page scrolled');
  assert.equal(cards[2].dataset.grade, 'right');
  await otherTab(({ exam }) => { exam.grades = exam.grades.map(() => 'right'); });
  assert.equal(page.querySelector('[data-exam-score-title]').textContent, '100점');
  await otherTab((data) => { data.exam = null; });
  assert.equal(page.body.dataset.examState, 'start');
});

test('quitting or putting away an exam never drops what another tab saved behind the dialog', async () => {
  const click = async (name) => { page.querySelector(`[data-exam-${name}]`).onclick(); await new Promise((r) => setTimeout(r, 80)); };
  /* the browser shows another tab's write only after the dialog has closed */
  const behindDialog = (change) => { window.confirm = () => { setTimeout(() => updateExams(change)); return true; }; };
  const now = Date.now();
  await otherTab((data) => { data.exam = createExam({ kind: 'fixed', minutes: 60, now }); });
  behindDialog(({ exam }) => submitExam(exam, now, () => 'differs'));
  await click('quit');
  assert.equal(loadExams().exam?.submittedAt, now);
  assert.equal(page.body.dataset.examState, 'result');
  behindDialog((data) => { data.exam = createExam({ kind: 'fixed', minutes: 60, now: now + 1 }); });
  await click('again');
  assert.equal(loadExams().exam?.startedAt, now + 1);
  assert.equal(page.body.dataset.examState, 'running');
  window.confirm = () => true;
  await click('quit');
  assert.equal(loadExams().exam, null);
});
