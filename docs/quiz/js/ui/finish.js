/* The sheet after the last card: how it went and what to do next. */
import { el } from './dom.js';
import { markSvg } from './mark.js';

export function createFinishSheet() {
  const title = el('h2', { class: 'finish-title' });
  const score = el('p', { class: 'finish-score' });
  const note = el('p', { class: 'finish-note' });
  const actions = el('div', { class: 'finish-actions' });
  const node = el('section', { class: 'finish-sheet', 'aria-label': '푼 결과', hidden: true }, title, score, note, actions);
  const count = (grade, text) => el('span', {}, el('span', { class: 'grade-glyph' }, markSvg(grade)), text);
  return {
    node,
    hide() { node.hidden = true; },
    show({ title: heading, right, wrong, note: parts = [], actions: buttons }) {
      title.textContent = heading;
      score.replaceChildren(count('right', `맞음 ${right}`), count('wrong', `틀림 ${wrong}`));
      note.replaceChildren(...parts);
      note.hidden = !parts.length;
      actions.replaceChildren(...buttons);
      node.hidden = false;
    }
  };
}
