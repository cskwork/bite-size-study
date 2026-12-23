/* Timed mock exam: choose a paper, write answers against the clock, submit, grade.
 * The rules are in ../exam.js. The clock is startedAt + minutes, so a reload never adds time. */
import { compareAnswer } from '../answer.js';
import { EXAM_DECK_ID, findDeck } from '../catalog.js';
import {
  PASS_SCORE, answeredCount, createExam, examResult, formatRemaining, recordResult, remainingMs, scoreBySubject,
  submitExam, writeAnswer
} from '../exam.js';
import { gradeOf, setAnswer, setGrade } from '../progress.js';
import { describeCard, loadCards } from '../questions.js';
import { EXAM_KEY, loadExams, updateExams, updateProgress } from '../storage.js';
import { createAnswerField, enhanceCard } from '../ui/card.js';
import { el } from '../ui/dom.js';

const KIND_NAMES = { fixed: '통합 모의고사', random: '무작위 20문제' };
const WARNINGS = [[10, '시험 시간이 10분 남았습니다.'], [1, '시험 시간이 1분 남았습니다.']];

const $ = (name) => document.querySelector(`[data-exam-${name}]`);
let clock = 0;
let visit = 0;
let followSaved = () => false;

export function initExamPage() {
  $('form').addEventListener('submit', (event) => {
    event.preventDefault();
    const choice = new FormData(event.target);
    const running = loadExams().exam;
    if (running && running.submittedAt === null) return open(); /* started in another tab */
    updateExams((data) => {
      data.exam = createExam({ kind: choice.get('kind'), minutes: Number(choice.get('minutes')), now: Date.now() });
    });
    open();
  });
  window.addEventListener('storage', (event) => {
    if (event.key !== EXAM_KEY) return;
    if (!followSaved()) open(); /* this tab keeps its place unless the exam ended or changed elsewhere */
  });
  open();
}

/* Shows whatever the saved state says: no exam, a running one, or one to grade. */
async function open() {
  const turn = ++visit;
  clearInterval(clock);
  const { exam } = loadExams();
  if (!exam) return showStart();
  setView('loading');
  let cards;
  try {
    cards = await loadCards(exam.items);
  } catch {
    if (turn !== visit) return;
    setView('error');
    $('retry').onclick = open;
    return;
  }
  if (turn !== visit) return; /* a double click or another tab opened it again meanwhile */
  if (exam.submittedAt === null) showPaper(exam, cards);
  else showResult(exam, cards);
}

function setView(view) {
  document.body.dataset.examState = view;
  document.querySelectorAll('[data-exam-view]').forEach((node) => { node.hidden = node.dataset.examView !== view; });
}

/* The authored mock exam mixes subjects; its topic tags read "SQL · JOIN 결과". */
function subjectOf(deckId, card) {
  return deckId === EXAM_DECK_ID ? card.querySelector('.q-topic').textContent.split(' · ')[0] : findDeck(deckId).name;
}

function leaveExam() {
  updateExams((data) => { data.exam = null; });
  open();
  focusTop(document.querySelector('[data-exam-view="start"] h1'));
}

/* While a dialog is open this tab does not see what other tabs save. Those writes arrive just
 * after it closes, so callers read the saved exam again once this resolves. */
async function ask(message) {
  const yes = window.confirm(message);
  await new Promise((resolve) => setTimeout(resolve, 50));
  return yes;
}

function focusTop(heading) {
  window.scrollTo(0, 0);
  heading.focus({ preventScroll: true });
}

/* ---------- start ---------- */
function showStart() {
  setView('start');
  const { history } = loadExams();
  $('history').hidden = !history.length;
  $('history-rows').replaceChildren(...history.map((entry) =>
    el('tr', {},
      el('td', { text: new Date(entry.startedAt).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' }) }),
      el('td', { text: KIND_NAMES[entry.kind] || '' }),
      el('td', { text: `${entry.score}점` }))));
}

/* ---------- running ---------- */
function showPaper(exam, cards) {
  setView('running');
  const strip = $('strip');
  const stage = $('stage');
  const total = exam.items.length;
  const questions = cards.map(describeCard);

  const slots = exam.items.map((_, i) =>
    el('button', { type: 'button', class: 'slot', text: String(i + 1), onclick: () => go(i) }));
  strip.replaceChildren(...slots);

  let shown = exam.current; /* another tab can be at another question */

  /* Another tab may have written answers, submitted, or quit. False when this paper is over. */
  function follow() {
    const { exam: saved } = loadExams();
    if (!isThisPaper(saved)) return false;
    exam = saved;
    renderProgress();
    /* Every keystroke here is saved, so a different stored text is a newer one from another tab. */
    const field = stage.querySelector('.answer-input');
    if (field.value !== exam.answers[shown]) field.value = exam.answers[shown];
    return true;
  }
  followSaved = follow;

  const isThisPaper = (saved) => !!saved && saved.startedAt === exam.startedAt && saved.submittedAt === null;

  function save(change) {
    updateExams(({ exam: saved }) => {
      if (!isThisPaper(saved)) return;
      change(saved);
      exam = saved;
    });
  }

  function renderProgress() {
    $('answered').textContent = `답안 ${answeredCount(exam)} / ${total}`;
    slots.forEach((slot, i) => {
      const written = !!exam.answers[i].trim();
      slot.toggleAttribute('data-written', written);
      slot.setAttribute('aria-label', `${i + 1}번, ${written ? '답 씀' : '답 없음'}`);
      if (i === shown) slot.setAttribute('aria-current', 'true'); else slot.removeAttribute('aria-current');
    });
  }

  function renderQuestion() {
    const i = shown;
    const source = cards[i];
    const heading = el('h2', { class: 'q-num', tabindex: '-1', text: `문제 ${i + 1}` });
    const body = source.querySelector('.question-body').cloneNode(true);
    body.append(createAnswerField({
      id: 'exam-answer',
      exact: questions[i].exact,
      value: exam.answers[i],
      onInput: (text) => { save((saved) => writeAnswer(saved, i, text)); renderProgress(); }
    }));
    stage.replaceChildren(el('article', { class: 'question-card', 'data-group': source.dataset.group },
      el('div', { class: 'question-header' }, heading,
        /* only the subject: some topic tags name the answer */
        el('div', { class: 'q-meta' }, el('span', { class: 'q-topic', text: subjectOf(exam.items[i].deck, source) }))),
      body));
    $('prev').disabled = i === 0;
    $('next').hidden = i === total - 1;
    $('submit-last').hidden = i !== total - 1;
    renderProgress();
    slots[i].scrollIntoView({ block: 'nearest', inline: 'center' });
    return heading;
  }

  function go(i) {
    shown = i;
    save((saved) => { saved.current = i; });
    focusTop(renderQuestion());
  }

  function submit() {
    if (!follow()) return open();
    save((saved) => submitExam(saved, Date.now(), (answer, i) => compareAnswer(answer, questions[i].official, questions[i])));
    /* Results join the subject records, so misses reach the 오답 노트. A question left
     * blank says nothing about an earlier grade, so it only fills an empty one. */
    updateProgress((data) => exam.items.forEach(({ deck, q }, i) => {
      const written = !!exam.answers[i].trim();
      if (written) setAnswer(data, deck, q, exam.answers[i]);
      if (exam.grades[i] && (written || !gradeOf(data, deck, q))) setGrade(data, deck, q, exam.grades[i]);
    }));
    clearInterval(clock);
    showResult(exam, cards);
  }

  async function askToSubmit() {
    if (!follow()) return open();
    const blank = total - answeredCount(exam);
    const warning = blank ? `답을 쓰지 않은 문제가 ${blank}개 있습니다. ` : '';
    if (await ask(`${warning}제출하면 답을 고칠 수 없습니다. 제출할까요?`)) submit();
  }

  const warned = new Set();
  function tick() {
    const left = remainingMs(exam, Date.now());
    $('clock').textContent = formatRemaining(left);
    $('clock').toggleAttribute('data-late', left <= 10 * 60_000);
    for (const [minutes, message] of WARNINGS) {
      if (left > minutes * 60_000 || left <= (minutes - 1) * 60_000 || warned.has(minutes)) continue;
      warned.add(minutes);
      $('announce').textContent = message;
    }
    if (!left) submit();
  }

  $('prev').onclick = () => go(shown - 1);
  $('next').onclick = () => go(shown + 1);
  $('submit').onclick = askToSubmit;
  $('submit-last').onclick = askToSubmit;
  $('quit').onclick = async () => {
    if (!await ask('시험을 그만둘까요? 지금까지 쓴 답이 지워집니다.')) return;
    if (!follow()) return open(); /* submitted in another tab while the question was open */
    leaveExam();
  };

  focusTop(renderQuestion());
  clock = setInterval(tick, 1000);
  tick();
}

/* ---------- result ---------- */
function showResult(exam, cards) {
  setView('result');
  const subjects = cards.map((card, i) => subjectOf(exam.items[i].deck, card));
  const views = cards.map((source, i) => {
    const { deck, q } = exam.items[i];
    const card = source.cloneNode(true);
    card.querySelector('.q-num').textContent = `문제 ${i + 1}`;
    card.querySelector('details').open = !exam.grades[i];
    const view = enhanceCard(card, {
      answer: exam.answers[i],
      onGrade: (grade) => {
        if (!follow()) return open();
        const data = updateExams((saved) => {
          saved.exam.grades[i] = grade;
          saved.history = recordResult(saved.history, saved.exam);
        });
        exam = data.exam;
        updateProgress((progress) => setGrade(progress, deck, q, grade));
        view.setGrade(grade, { animate: true });
        renderScore();
      }
    });
    view.setGrade(exam.grades[i]);
    return { card, view };
  });
  $('cards').replaceChildren(...views.map(({ card }) => card));

  /* Another tab may have graded, or put this result away. Only the marks and the score change,
   * so an explanation being read here stays open and in place. False when the result is gone. */
  function follow() {
    const { exam: saved } = loadExams();
    if (!saved || saved.startedAt !== exam.startedAt || saved.submittedAt === null) return false;
    const before = exam;
    exam = saved;
    views.forEach(({ view }, i) => { if (exam.grades[i] !== before.grades[i]) view.setGrade(exam.grades[i]); });
    renderScore();
    return true;
  }
  followSaved = follow;

  function renderScore() {
    const result = examResult(exam);
    const done = !result.pending;
    $('score-title').textContent = done ? `${result.score}점` : `직접 채점할 문제 ${result.pending}개`;
    $('score-text').textContent = done
      ? `${result.total}문제 중 ${result.right}문제를 맞혔습니다. ` + (result.passed
        ? `합격 기준인 ${PASS_SCORE}점 이상입니다.`
        : `합격 기준인 ${PASS_SCORE}점까지 ${PASS_SCORE - result.score}점 부족합니다.`)
      : '정답과 같은 답은 맞음으로, 빈 답은 틀림으로 표시했습니다. 나머지는 정답과 비교해 직접 채점하세요.';
    const next = exam.grades.findIndex((grade) => !grade);
    $('grade-next').hidden = done;
    $('grade-next').onclick = () => {
      const { card } = views[next];
      card.querySelector('details').open = true;
      card.scrollIntoView();
      card.querySelector('.grade-btn').focus({ preventScroll: true });
    };
    $('to-review').hidden = !done || result.right === result.total;
    $('score-note').hidden = !done;
    $('subjects').hidden = !done;
    $('subject-rows').replaceChildren(...scoreBySubject(exam, subjects).map((row) =>
      el('tr', {},
        el('th', { scope: 'row', text: row.name }),
        el('td', { text: `${row.right} / ${row.total}` }))));
  }

  $('again').onclick = async () => {
    if (examResult(exam).pending
      && !await ask('아직 채점하지 않은 문제가 있어 점수가 남지 않습니다. 새 시험을 준비할까요?')) return;
    if (!follow()) return open();
    leaveExam();
  };

  updateExams((data) => { data.history = recordResult(data.history, exam); });
  renderScore();
  focusTop($('score-title'));
}
