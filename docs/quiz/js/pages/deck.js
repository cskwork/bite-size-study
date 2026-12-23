/* A subject page: write, reveal, grade, and filter to what is left. */
import { findDeck } from '../catalog.js';
import { answerOf, clearDeck, deckStats, gradeOf, setAnswer, setGrade } from '../progress.js';
import { PROGRESS_KEY, loadProgress, updateProgress } from '../storage.js';
import { enhanceCard } from '../ui/card.js';
import { el } from '../ui/dom.js';
import { createEmptyState } from '../ui/empty.js';

const FILTERS = {
  all: () => true,
  todo: (grade) => !grade,
  wrong: (grade) => grade === 'wrong'
};
const EMPTY_TEXT = {
  todo: ['모든 문제를 채점했어요', '틀린 문제만 다시 풀어 보거나, 다른 과목으로 넘어가 보세요.'],
  wrong: ['틀린 문제가 없어요', '채점하면서 “틀렸어요”를 누른 문제가 여기에 모입니다.']
};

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
    slot.addEventListener('click', () => { if (card.hidden) setFilter('all'); });
    const view = enhanceCard(card, {
      answer: answerOf(loadProgress(), deck.id, q),
      onAnswer: (text) => {
        updateProgress((data) => { setAnswer(data, deck.id, q, text); touchLast(data, q); });
        renderSummary();
      },
      onGrade: (grade) => {
        let next;
        updateProgress((data) => {
          next = gradeOf(data, deck.id, q) === grade ? '' : grade; /* pressing again clears it */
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
  questions.at(-1).card.after(empty.node);

  /* The list is decided when a filter is chosen. Grading a card must not make it
   * disappear while its explanation is being read. */
  function setFilter(next) {
    filter = next;
    const data = loadProgress();
    filterButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.filter === next)));
    document.body.classList.toggle('is-filtered', next !== 'all');
    let shown = 0;
    for (const { q, card } of questions) {
      card.hidden = !FILTERS[next](gradeOf(data, deck.id, q));
      if (!card.hidden) shown++;
    }
    if (shown) empty.hide(); else empty.show(...EMPTY_TEXT[next]);

    const url = new URL(window.location.href);
    if (next === 'all') url.searchParams.delete('filter'); else url.searchParams.set('filter', next);
    window.history.replaceState(null, '', url);
  }

  function renderSummary() {
    const data = loadProgress();
    const stats = deckStats(data, deck);
    tallyText.textContent = `${stats.graded} / ${stats.total} 채점 · 맞음 ${stats.right} · 틀림 ${stats.wrong}`;
    resetButton.disabled = !stats.graded && !stats.written;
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
    if (event.key === PROGRESS_KEY || event.key === null) renderAll();
  });

  renderAll();
  const wanted = new URL(window.location.href).searchParams.get('filter');
  setFilter(Object.hasOwn(FILTERS, wanted || '') ? wanted : 'all');

  /* the answer sheets just added height above the linked card */
  const linked = questions.find(({ card }) => '#' + card.id === window.location.hash);
  const [visit] = performance.getEntriesByType('navigation');
  if (linked && visit?.type === 'navigate') linked.card.scrollIntoView();
}
