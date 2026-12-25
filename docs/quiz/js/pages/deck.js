/* A subject page: write, reveal, grade, and filter to what is left. */
import { findDeck } from '../catalog.js';
import { answerOf, clearDeck, deckStats, gradeOf, nextTarget, setAnswer, setGrade } from '../progress.js';
import { PROGRESS_KEY, loadProgress, updateProgress } from '../storage.js';
import { enhanceCard } from '../ui/card.js';
import { el } from '../ui/dom.js';
import { createEmptyState } from '../ui/empty.js';
import { createFinishSheet } from '../ui/finish.js';
import { foldCode } from '../ui/code.js';

const FILTERS = {
  all: () => true,
  todo: (grade) => !grade,
  wrong: (grade) => grade === 'wrong'
};
const DOUBLE_TAP_MS = 800;

export function initDeckPage(deckId) {
  const deck = findDeck(deckId);
  const tally = document.querySelector('[data-tally]');
  const tallyText = document.querySelector('[data-tally-text]');
  const filterButtons = [...document.querySelectorAll('[data-filter]')];
  const resetButton = document.querySelector('[data-reset]');
  let filter = 'all';

  const touchLast = (data, q) => { data.last = { deck: deck.id, q, at: Date.now() }; };

  const questions = [...document.querySelectorAll('.question-card[data-q]')].map((card) => {
    const q = Number(card.dataset.q);
    const slot = el('a', { href: '#q-' + q, class: 'slot', text: String(q) });
    /* a number always leads to its card, even when the filter hides it */
    slot.addEventListener('click', () => { if (card.hidden) setFilter('all', { move: false }); });
    foldCode(card);
    let gradedAt = 0;
    const view = enhanceCard(card, {
      answer: answerOf(loadProgress(), deck.id, q),
      onAnswer: (text) => {
        updateProgress((data) => { setAnswer(data, deck.id, q, text); touchLast(data, q); });
        renderSummary();
      },
      onGrade: (grade) => {
        /* pressing the shown grade again clears it, but not as the second half of a double tap */
        const again = card.dataset.grade === grade;
        if (again && Date.now() - gradedAt < DOUBLE_TAP_MS) return;
        gradedAt = Date.now();
        const next = again ? '' : grade;
        updateProgress((data) => {
          setGrade(data, deck.id, q, next);
          touchLast(data, q);
        });
        view.setGrade(next, { animate: true });
        renderSummary();
      },
      onReveal: () => updateProgress((data) => touchLast(data, q))
    });
    return { q, card, slot, view };
  });

  tally.setAttribute('role', 'navigation');
  tally.setAttribute('aria-label', '문제 번호');
  tally.removeAttribute('aria-hidden');
  tally.append(...questions.map(({ slot }) => slot));

  const empty = createEmptyState(
    el('button', { type: 'button', class: 'chip-button', text: '전체 문제 보기', onclick: () => setFilter('all') }));
  const finish = createFinishSheet();
  questions.at(-1).card.after(empty.node, finish.node);

  /* The list is decided when a filter is chosen. Grading a card must not make it
   * disappear while its explanation is being read. Wrong questions start over: seeing the
   * old answer and the solution first would leave nothing to solve. */
  function setFilter(next, { move = true } = {}) {
    if (filter === 'wrong' && next !== 'wrong') renderAll();
    filter = next;
    const data = loadProgress();
    filterButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.filter === next)));
    document.body.classList.toggle('is-filtered', next !== 'all');
    for (const { q, card, view } of questions) {
      card.hidden = !FILTERS[next](gradeOf(data, deck.id, q));
      if (next === 'wrong' && !card.hidden) view.restart();
    }
    const first = questions.find(({ card }) => !card.hidden);
    const stats = deckStats(data, deck);
    if (first || stats.graded === stats.total) empty.hide();
    else empty.show('틀린 문제가 없어요', '채점하면서 “틀렸어요”를 누른 문제가 여기에 모입니다.');
    renderFinish(data, stats);
    if (move) {
      if (first && next !== 'all') first.card.scrollIntoView(); else window.scrollTo(0, 0);
    }

    const url = new URL(window.location.href);
    if (move) url.hash = '';
    if (next === 'all') url.searchParams.delete('filter'); else url.searchParams.set('filter', next);
    window.history.replaceState(null, '', url);
  }

  function renderFinish(data, { right, wrong, graded, total }) {
    if (!graded || !empty.node.hidden) return finish.hide();
    const button = (type, text, next) =>
      el('button', { type: 'button', class: type, text, onclick: () => setFilter(next) });
    const link = (type, text, href) => el('a', { class: type, href, text });
    const next = nextTarget(data, deck.id);
    const nextLink = (type) => (next
      ? link(type, `다음 과목: ${next.deck.name}`, `${next.deck.id}.html#q-${next.q}`)
      : link(type, '모의고사로 실력 확인하기', 'exam.html'));
    const retry = (type) => button(type, `틀린 문제 ${wrong}개 다시 풀기`, 'wrong');
    const open = total - graded;
    const actions = open
      ? [button('btn-primary', `안 푼 문제 ${open}개 풀기`, 'todo'), ...(wrong ? [retry('btn-outline')] : [])]
      : wrong ? [retry('btn-primary'), nextLink('btn-outline')] : [nextLink('btn-primary')];
    finish.show({
      title: open
        ? `${deck.name} ${total}문제 중 ${graded}문제를 풀었어요`
        : `${deck.name} ${total}문제를 모두 ${wrong ? '풀었어요' : '맞혔어요'}`,
      right,
      wrong,
      note: wrong ? ['틀린 문제는 ', link('', '오답 노트', 'review.html'), '에도 모여 있어요.'] : [],
      actions
    });
  }

  function renderSummary() {
    const data = loadProgress();
    const stats = deckStats(data, deck);
    tallyText.textContent = `${stats.graded} / ${stats.total} 채점 · 맞음 ${stats.right} · 틀림 ${stats.wrong}`;
    resetButton.disabled = !stats.graded && !stats.written;
    renderFinish(data, stats);
    for (const { q, slot } of questions) {
      const grade = gradeOf(data, deck.id, q);
      slot.dataset.grade = grade;
      slot.setAttribute('aria-label', `${q}번, ${{ right: '맞음', wrong: '틀림' }[grade] || '채점 전'}`);
    }
  }

  function renderAll() {
    const data = loadProgress();
    for (const { q, view } of questions) {
      view.setGrade(gradeOf(data, deck.id, q));
      view.setAnswer(answerOf(data, deck.id, q));
    }
    renderSummary();
  }

  filterButtons.forEach((button) => button.addEventListener('click', () => setFilter(button.dataset.filter)));

  resetButton.addEventListener('click', () => {
    const { graded, written } = deckStats(loadProgress(), deck);
    const what = [graded && `채점 기록 ${graded}개`, written && `적어 둔 답 ${written}개`].filter(Boolean).join('와 ');
    if (!window.confirm(`${deck.name}의 ${what}를 지울까요? 되돌릴 수 없어요.`)) return;
    updateProgress((data) => clearDeck(data, deck.id));
    questions.forEach(({ card }) => { card.querySelector('details').open = false; });
    renderAll();
    setFilter(filter);
  });

  window.addEventListener('storage', (event) => {
    if (event.key !== PROGRESS_KEY && event.key !== null) return;
    if (filter === 'wrong') renderSummary(); else renderAll(); /* keep a new try as it is */
  });

  renderAll();
  const wanted = new URL(window.location.href).searchParams.get('filter');
  setFilter(Object.hasOwn(FILTERS, wanted || '') ? wanted : 'all', { move: false });

  /* the answer sheets just added height above the linked card */
  const linked = questions.find(({ card }) => '#' + card.id === window.location.hash);
  const [visit] = performance.getEntriesByType('navigation');
  if (linked && visit?.type === 'navigate') {
    linked.card.scrollIntoView();
    /* While the address names a card, Safari goes back to it on every layout. That is wanted
     * until the fonts are in and unwanted afterwards, when the reader has moved on. */
    const settle = () => document.fonts.ready.then(() => requestAnimationFrame(() => {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }));
    if (document.readyState === 'complete') settle(); else window.addEventListener('load', settle, { once: true });
  }
}
