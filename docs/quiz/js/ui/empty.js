import { el } from './dom.js';

export function createEmptyState(action) {
  const title = el('p', { class: 'empty-title' });
  const body = el('p', { class: 'empty-body' });
  const node = el('div', { class: 'empty-state', hidden: true },
    el('img', { src: 'img/empty-ring.webp', alt: '', width: 160, height: 160, loading: 'lazy' }), title, body, action);
  return {
    node,
    show(titleText, bodyText) {
      title.textContent = titleText;
      body.textContent = bodyText;
      node.hidden = false;
    },
    hide() { node.hidden = true; }
  };
}
