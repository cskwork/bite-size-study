/* 오답 노트: every question marked wrong, from all subjects, to solve again. */
import { DECKS, findDeck } from '../catalog.js';
import { gradeOf, setAnswer, setGrade, wrongQuestions } from '../progress.js';
import { loadCards } from '../questions.js';
import { PROGRESS_KEY, loadProgress, updateProgress } from '../storage.js';
import { enhanceCard } from '../ui/card.js';
import { el } from '../ui/dom.js';
import { createEmptyState } from '../ui/empty.js';
import { createFinishSheet } from '../ui/finish.js';

export async function initReviewPage() {
  const list = document.querySelector('[data-review-list]');
  const summary = document.querySelector('[data-review-summary]');
  const chips = document.querySelector('[data-review-filter]');
  /* fixed for this visit, so a question answered right stays until the reader moves on */
  const items = wrongQuestions(loadProgress());

  if (!items.length) {
    const empty = createEmptyState(el('a', { class: 'chip-button', href: 'index.html#decks-title', text: '과목 고르기' }));
    empty.show('다시 풀 문제가 없어요', '과목이나 모의고사를 채점하면서 “틀렸어요”를 누른 문제가 여기에 모입니다.');
    summary.textContent = '틀린 문제 0개';
    list.replaceChildren(empty.node);
    return;
  }

  let cards;
  try {
    cards = await loadCards(items);
  } catch {
    summary.textContent = '문제를 불러오지 못했습니다';
    list.replaceChildren(el('div', { class: 'load-error', role: 'alert' },
      el('p', { text: '인터넷 연결을 확인한 뒤 다시 시도해 주세요. 오답 기록은 그대로 있습니다.' }),
      el('button', { type: 'button', class: 'chip-button', text: '다시 불러오기', onclick: initReviewPage })));
    return;
  }

  let known = loadProgress(); /* the grades this tab has seen */
  const views = cards.map((card, i) => {
    const { deck, q } = items[i];
    const number = card.querySelector('.q-num');
    number.textContent = `${findDeck(deck).name} ${q}번`;
    const view = enhanceCard(card, {
      answer: '', /* solve again without seeing the earlier answer */
      onAnswer: (text) => updateProgress((data) => setAnswer(data, deck, q, text)),
      onGrade: (grade) => {
        known = updateProgress((data) => setGrade(data, deck, q, grade));
        view.setGrade(grade, { animate: true });
        renderSummary();
      }
    });
    view.setGrade('');
    return view;
  });
  const finish = createFinishSheet();
  list.replaceChildren(...cards, finish.node);

  function renderSummary() {
    const data = loadProgress();
    const fixed = items.filter(({ deck, q }) => gradeOf(data, deck, q) === 'right').length;
    summary.textContent = `틀린 문제 ${items.length}개` + (fixed ? ` · 다시 맞힌 문제 ${fixed}개` : '');
    if (!cards.some((card) => card.dataset.grade)) return finish.hide();
    const left = wrongQuestions(data).length;
    const home = (type) => el('a', { class: type, href: 'index.html#decks-title', text: '과목 고르기' });
    finish.show({
      title: left ? `${items.length}문제 중 ${fixed}문제를 다시 맞혔어요` : '틀린 문제를 모두 다시 맞혔어요',
      right: fixed,
      wrong: left,
      actions: left
        ? [el('a', { class: 'btn-primary', href: 'review.html', text: `남은 문제 ${left}개 다시 풀기` }), home('btn-outline')]
        : [home('btn-primary')]
    });
  }

  const showDeck = (wanted) => {
    cards.forEach((card, i) => { card.hidden = wanted !== 'all' && items[i].deck !== wanted; });
    chips.querySelectorAll('button').forEach((chip) =>
      chip.setAttribute('aria-pressed', String(chip.dataset.deck === wanted)));
  };
  const chip = (id, label, count) =>
    el('button', { type: 'button', 'data-deck': id, onclick: () => showDeck(id), text: `${label} ${count}` });
  const decks = DECKS.map((deck) => [deck, items.filter((item) => item.deck === deck.id).length]).filter(([, n]) => n);
  chips.replaceChildren(chip('all', '전체', items.length), ...decks.map(([deck, n]) => chip(deck.id, deck.name, n)));
  chips.hidden = decks.length < 2;

  showDeck('all');
  renderSummary();

  /* a grade given in another tab shows here; the list itself stays as it was opened */
  window.addEventListener('storage', (event) => {
    if (event.key !== PROGRESS_KEY) return;
    const data = loadProgress();
    items.forEach(({ deck, q }, i) => {
      const grade = gradeOf(data, deck, q);
      if (grade !== gradeOf(known, deck, q)) views[i].setGrade(grade);
    });
    known = data;
    renderSummary();
  });
}
