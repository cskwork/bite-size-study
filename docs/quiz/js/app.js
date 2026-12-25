/* Entry for every page. <body data-page> picks the module; data-deck names the subject. */
import { initNav } from './ui/nav.js';
import { initOfflineStatus } from './ui/offline.js';
import { migrateLegacyProgress } from './storage.js';

const PAGES = {
  hub: () => import('./pages/hub.js').then((page) => page.initHubPage()),
  deck: () => import('./pages/deck.js').then((page) => page.initDeckPage(document.body.dataset.deck)),
  review: () => import('./pages/review.js').then((page) => page.initReviewPage()),
  exam: () => import('./pages/exam.js').then((page) => page.initExamPage())
};

initNav();
initOfflineStatus();
migrateLegacyProgress();
PAGES[document.body.dataset.page]();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* offline cache is optional */ });
  });
}
