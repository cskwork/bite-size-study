/* Adds the working parts to an authored question card: answer sheet, comparison, grading. */
import { compareAnswer } from '../answer.js';
import { MAX_ANSWER_LENGTH } from '../progress.js';
import { describeCard } from '../questions.js';
import { el } from './dom.js';
import { markSvg } from './mark.js';

const VERDICTS = {
  match: '정답과 같습니다.',
  close: '글자는 같지만 띄어쓰기나 기호가 다릅니다. 실행 결과 문제는 출력 모양까지 같아야 합니다.',
  differs: '정답과 표현이 다릅니다. 뜻이 같은지 직접 비교해 채점하세요.',
  differsExact: '정답과 다릅니다. 해설을 보고 어디서 달라졌는지 확인하세요.',
  empty: '답을 쓰지 않았습니다.'
};

export function createAnswerField({ id, exact, value, onInput }) {
  const field = el('textarea', {
    id,
    class: 'answer-input',
    rows: exact ? 3 : 2,
    maxlength: MAX_ANSWER_LENGTH,
    autocomplete: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    placeholder: exact ? '출력되는 그대로 쓰세요' : '답을 쓰세요'
  });
  field.value = value;
  field.addEventListener('input', () => onInput(field.value));
  return el('div', { class: 'answer-sheet' }, el('label', { for: id, text: '내 답' }), field);
}

/* Whether the written answer equals the official one. The text itself is repeated only
 * when there is no answer field right above to read it from. */
function renderComparison(box, answer, question, withText) {
  const { official, exact } = question;
  const verdict = compareAnswer(answer, official, question);
  box.dataset.verdict = verdict;
  box.replaceChildren(
    el('p', { class: 'my-answer-label', text: withText ? '내가 쓴 답' : '내 답과 비교' }),
    ...(withText && answer.trim() ? [el('pre', { class: 'my-answer-text', text: answer.trimEnd() })] : []),
    el('p', { class: 'my-answer-verdict', text: VERDICTS[exact && verdict === 'differs' ? 'differsExact' : verdict] })
  );
}

/* options:
 *   answer          text to start with
 *   onAnswer(text)  called while typing; leave out for a read-only card (exam result)
 *   onGrade(grade)  called with 'right' or 'wrong'
 *   onReveal()      called when the answer is opened
 * Returns { setGrade(grade, { animate }), setAnswer(text), restart() }.
 */
export function enhanceCard(card, { answer, onAnswer, onGrade, onReveal }) {
  const question = describeCard(card);
  const details = card.querySelector('details');
  const content = card.querySelector('.answer-content');
  const number = card.querySelector('.q-num');
  const name = number.textContent.trim();

  const box = card.querySelector('.answer-value');
  /* multi-line program output (Python, SQL result rows) keeps its line breaks */
  if (box.textContent.includes('\n') && !box.querySelector('br')) box.classList.add('is-pre');

  const mark = el('span', { class: 'mark', 'aria-hidden': 'true' });
  card.querySelector('.question-header').append(mark);
  const status = el('span', { class: 'visually-hidden' });
  number.append(status);

  const mine = el('div', { class: 'my-answer' });
  content.prepend(mine);
  const compare = () => {
    mine.hidden = !!onAnswer && !answer.trim();
    renderComparison(mine, answer, question, !onAnswer);
  };

  let field = null;
  if (onAnswer) {
    const sheet = createAnswerField({
      id: card.id + '-answer',
      exact: question.exact,
      value: answer,
      onInput: (text) => {
        answer = text;
        compare();
        onAnswer(text);
      }
    });
    field = sheet.querySelector('textarea');
    card.querySelector('.question-body').append(sheet);
  }

  const buttons = [['right', '맞았어요'], ['wrong', '틀렸어요']].map(([grade, text]) =>
    el('button', { type: 'button', class: 'grade-btn', 'aria-pressed': 'false', 'data-grade-button': grade, onclick: () => onGrade(grade) },
      el('span', { class: 'grade-glyph' }, markSvg(grade)), text));
  content.append(
    el('div', { class: 'grade', role: 'group', 'aria-label': name + ' 채점' },
      el('span', { class: 'grade-label', text: '내 답은 어땠나요?' }), ...buttons));

  if (onReveal) details.addEventListener('toggle', () => { if (details.open) onReveal(); });
  compare();

  return {
    setGrade(grade, { animate = false } = {}) {
      card.dataset.grade = grade;
      mark.replaceChildren(...(grade ? [markSvg(grade)] : []));
      mark.classList.toggle('draw', animate);
      status.textContent = { right: ' (맞음)', wrong: ' (틀림)' }[grade] || '';
      buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.gradeButton === grade)));
    },
    setAnswer(text) {
      answer = text;
      if (field) field.value = text;
      compare();
    },
    /* a fresh try: no earlier answer, mark or open explanation */
    restart() {
      details.open = false;
      this.setAnswer('');
      this.setGrade('');
    }
  };
}
