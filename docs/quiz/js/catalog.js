/* The 12 decks, in nav order. tests/content.test.js checks this against the pages. */
export const DECKS = [
  { id: 'java', name: 'Java', group: 'code', total: 10 },
  { id: 'python', name: 'Python', group: 'code', total: 10 },
  { id: 'c', name: 'C언어', group: 'code', total: 10 },
  { id: 'algorithm', name: '알고리즘', group: 'code', total: 10 },
  { id: 'sql', name: 'SQL', group: 'data', total: 10 },
  { id: 'db', name: 'DB설계', group: 'data', total: 10 },
  { id: 'network', name: '네트워크', group: 'theory', total: 10 },
  { id: 'os', name: '운영체제', group: 'theory', total: 10 },
  { id: 'software-engineering', name: '소프트웨어공학', group: 'theory', total: 10 },
  { id: 'uml', name: 'UML', group: 'theory', total: 10 },
  { id: 'newtech', name: '신기술', group: 'new', total: 10 },
  { id: 'integration', name: '모의고사', group: 'exam', total: 20 }
];

export const EXAM_DECK_ID = 'integration';

export function findDeck(id) {
  return DECKS.find((deck) => deck.id === id) || null;
}
