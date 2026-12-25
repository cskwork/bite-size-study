import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { DECKS } from '../js/catalog.js';
import { asksBothNames, compareAnswer, isCodeOutput } from '../js/answer.js';
import { allQuestions, questionsOf, read, root } from './pages.js';

const pages = readdirSync(root).filter((name) => name.endsWith('.html'));

test('the catalog matches the authored pages', () => {
  for (const deck of DECKS) {
    const questions = questionsOf(deck.id);
    assert.equal(questions.length, deck.total, deck.id);
    questions.forEach((question, i) => {
      assert.equal(question.q, i + 1, `${deck.id} numbering`);
      assert.equal(question.id, `q-${question.q}`);
      assert.ok(question.text, `${question.id} prompt`);
      assert.ok(question.answer && question.hasExplanation, `${deck.id} ${question.q} answer`);
    });
  }
  assert.equal(allQuestions().length, 130);
});

test('every answer box holds an answer, not a pointer or a working note', () => {
  for (const { deck, q, answer } of allQuestions()) {
    assert.doesNotMatch(answer, /해설 참조|사실상/, `${deck} ${q}`);
  }
  for (const deck of DECKS) assert.doesNotMatch(read(deck.id + '.html'), /재계산 필요|\(수정\)/, deck.id);
});

test('the official answer is always accepted as written', () => {
  for (const { deck, q, text, answer } of allQuestions()) {
    assert.equal(compareAnswer(answer, answer, { exact: isCodeOutput(text) }), 'match', `${deck} ${q}`);
  }
});

/* Single answers with two complete names. Every other answer needs all of its parts. */
const WHOLE_ALTERNATIVES = { 'integration 5': ['제1정규형', '1NF'] };

test('no part of an answer is accepted as the whole answer', () => {
  let checked = 0;
  for (const { deck, q, text, answer } of allQuestions()) {
    const options = { exact: isCodeOutput(text), needsBothNames: asksBothNames(text) };
    const allowed = WHOLE_ALTERNATIVES[`${deck} ${q}`] || [];
    const lines = answer.split('\n');
    const parts = new Set([
      ...[...answer.matchAll(/\(([^()]*)\)/g)].map((m) => m[1]),
      ...[/\n/, /[()]/, /[(),/→:;|—\n]|\s-\s/, /\s*(?:\(\d+\)|\([가-하]\)|[①-⑳])\s*/, /\s+/].flatMap((at) => answer.split(at)),
      ...(lines.length > 1 ? lines.map((_, skipped) => lines.filter((_, i) => i !== skipped).join('\n')) : [])
    ].map((part) => part.trim()));
    const plain = (value) => value.replace(/(?:^|\s)(?:\(\d+\)|[①-⑳])/g, '').replace(/[^\p{L}\p{N}]/gu, '');
    for (const part of parts) {
      /* a leftover that only lost its number or punctuation is still the whole answer */
      if (!plain(part) || plain(part) === plain(answer) || allowed.includes(plain(part))) continue;
      checked++;
      assert.notEqual(compareAnswer(part, answer, options), 'match', `${deck} ${q}: ${part}`);
    }
  }
  assert.ok(checked > 1000, String(checked));
});

test('the fixed paper tags every question with one of the 11 other subjects', () => {
  const topics = [...read('integration.html').matchAll(/class="q-topic">([^<]*)</g)].map((m) => m[1].split(' · ')[0]);
  const names = DECKS.filter((deck) => deck.id !== 'integration').map((deck) => deck.name);
  assert.equal(topics.length, 20);
  for (const topic of topics) assert.ok(names.includes(topic), topic);
});

test('questions that also ask for an explanation have it in the answer box', () => {
  const answer = (deck, q) => questionsOf(deck).find((question) => question.q === q).answer;
  assert.equal(compareAnswer('<<include>> <<extend>> <<include>>', answer('uml', 3)), 'differs');
  assert.equal(compareAnswer('초기\n관리\n정의\n정량적 관리\n최적화', answer('software-engineering', 8)), 'differs');
});

test('pages do not present questions as past exam papers', () => {
  for (const deck of DECKS) assert.doesNotMatch(read(deck.id + '.html'), /기출/, deck.id);
});

test('every page links to every deck and to the review page', () => {
  for (const page of pages) {
    const nav = read(page).match(/<nav[\s\S]*?<\/nav>/)[0];
    for (const target of [...DECKS.map((deck) => deck.id), 'review']) {
      assert.ok(nav.includes(`href="${target}.html"`), `${page} -> ${target}`);
    }
  }
});

test('the offline cache lists every page and module, and nothing that is missing', () => {
  const listed = [...read('sw.js').matchAll(/'\.\/([^']+)'/g)].map((m) => m[1]);
  const modules = readdirSync(new URL('js/', root), { recursive: true })
    .filter((name) => name.endsWith('.js'))
    .map((name) => 'js/' + name);
  for (const file of [...pages, ...modules]) assert.ok(listed.includes(file), file);
  for (const file of listed) assert.doesNotThrow(() => read(file), file);
});

const card = (deck, q) => read(deck + '.html').split(/(?=<div class="question-card")/)[q];
const rowsOf = (table) => [...table.matchAll(/<tr>(.*?)<\/tr>/g)].map((row) =>
  [...row[1].matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map((cell) => cell[1]));

/* Replays FIFO and LRU, so the drawn frames cannot drift from the answer or the steps. */
test('the page replacement tables show what the algorithms do', () => {
  const tables = [...card('os', 4).split('answer-content')[1].matchAll(/<table class="frames">[\s\S]*?<\/table>/g)].map((m) => m[0]);
  assert.equal(tables.length, 2);
  for (const [i, lru] of [false, true].entries()) {
    const [head, ...body] = rowsOf(tables[i]);
    const [f1, f2, f3, faults] = body.map((row) => row.slice(1));
    const frames = ['', '', ''];
    let order = [];
    let count = 0;
    head.slice(1).forEach((page, t) => {
      const hit = frames.includes(page);
      if (!hit) {
        const slot = frames.includes('') ? frames.indexOf('') : frames.indexOf(order.shift());
        frames[slot] = page;
        count++;
      }
      if (!hit || lru) order = [...order.filter((other) => other !== page), page];
      assert.deepEqual([f1[t], f2[t], f3[t]], frames, `${lru ? 'LRU' : 'FIFO'} at ${t}`);
      assert.equal(faults[t], hit ? '' : '●');
    });
    assert.ok(questionsOf('os')[3].answer.includes(`${lru ? 'LRU' : 'FIFO'}: ${count}회`));
  }
});

test('the index whose leaves are linked is a B+Tree, not a B-Tree', () => {
  assert.match(questionsOf('db')[6].answer, /^\(1\) B\+Tree/);
});

test('figures are drawn, not typed: no box characters that fall apart in a proportional font', () => {
  for (const deck of DECKS) assert.doesNotMatch(read(deck.id + '.html'), /[┌┐└┘├┤┬┴┼━╱╲]/, deck.id);
});

test('SQL with tied scores names an order for them', () => {
  assert.match(questionsOf('sql')[8].code, /ORDER BY SCORE DESC, NAME DESC/);
});
