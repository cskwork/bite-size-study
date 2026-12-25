/* Questions live in the deck pages. This module reads them from the DOM or fetches them,
 * so the exam and the review page never need a second copy of the content. */
import { findDeck } from './catalog.js';
import { asksBothNames, isCodeOutput } from './answer.js';
import { foldCode } from './ui/code.js';

/* Text of the 정답 box with one output line per line. Source indentation is dropped,
 * but non-breaking spaces are part of the answer (printf padding). */
function officialAnswer(card) {
  const box = card.querySelector('.answer-value').cloneNode(true);
  box.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
  return box.textContent
    .split('\n')
    .map((line) => line.replace(/^[ \t]+/, '').trimEnd())
    .filter(Boolean)
    .join('\n');
}

export function describeCard(card) {
  const text = card.querySelector('.q-text').textContent.replace(/\s+/g, ' ');
  return { official: officialAnswer(card), exact: isCodeOutput(text), needsBothNames: asksBothNames(text) };
}

const pages = new Map();

function loadPage(deckId) {
  if (!pages.has(deckId)) {
    const page = fetch(deckId + '.html').then(async (response) => {
      if (!response.ok) throw new Error(deckId + '.html: ' + response.status);
      return new DOMParser().parseFromString(await response.text(), 'text/html');
    });
    page.catch(() => pages.delete(deckId)); /* a retry fetches again */
    pages.set(deckId, page);
  }
  return pages.get(deckId);
}

/* Returns one fresh card per { deck, q }, dyed and labelled for use outside its own page. */
export async function loadCards(items) {
  await Promise.all([...new Set(items.map((item) => item.deck))].map(loadPage));
  return Promise.all(items.map(async ({ deck, q }) => {
    const source = (await loadPage(deck)).getElementById('q-' + q);
    if (!source) throw new Error(deck + '.html has no question ' + q);
    const card = document.importNode(source, true);
    card.id = deck + '-q-' + q;
    card.dataset.group = findDeck(deck).group;
    foldCode(card);
    return card;
  }));
}
