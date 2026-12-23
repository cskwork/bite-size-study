import { DECKS } from '../catalog.js';
import { answeredCount, formatRemaining, remainingMs } from '../exam.js';
import { deckStats, resumeTarget, wrongQuestions } from '../progress.js';
import { loadExams, loadProgress } from '../storage.js';

export function initHubPage() {
  render();
  /* the browser can restore this page from memory after a deck was graded */
  window.addEventListener('pageshow', (event) => { if (event.persisted) render(); });
  window.addEventListener('storage', render);
}

function render() {
  const data = loadProgress();
  let graded = 0;
  let total = 0;
  for (const deck of DECKS) {
    const stats = deckStats(data, deck);
    graded += stats.graded;
    total += stats.total;
    renderDeck(document.querySelector(`[data-deck-card="${deck.id}"]`), stats);
  }
  const wrong = wrongQuestions(data).length;

  document.querySelector('[data-hub-tally]').textContent = graded
    ? `전체 ${total}문제 중 ${graded}문제 채점, 틀린 문제 ${wrong}개`
    : '아직 채점한 문제가 없어요. 첫 카드부터 넘겨 보세요.';

  const resume = document.querySelector('[data-resume]');
  const target = resumeTarget(data);
  resume.href = target ? `${target.deck.id}.html#q-${target.q}` : 'exam.html';
  resume.querySelector('[data-resume-label]').textContent = !target
    ? '모의고사로 실력 확인하기'
    : graded || data.last ? `이어서 풀기 · ${target.deck.name} ${target.q}번` : '첫 문제부터 풀기';

  const review = document.querySelector('[data-review]');
  review.hidden = !wrong;
  review.textContent = `오답 노트 · ${wrong}문제`;

  renderExam();
}

function renderDeck(card, stats) {
  const meter = card.querySelector('[data-deck-meter]');
  meter.style.setProperty('--right', `${(stats.right / stats.total) * 100}%`);
  meter.style.setProperty('--wrong', `${(stats.wrong / stats.total) * 100}%`);
  card.querySelector('[data-deck-progress]').textContent = stats.graded
    ? `${stats.graded}/${stats.total} 채점${stats.wrong ? ` · 틀림 ${stats.wrong}` : ''}`
    : `${stats.total}문제`;
}

function renderExam() {
  const { exam, history } = loadExams();
  const status = document.querySelector('[data-exam-status]');
  const action = document.querySelector('[data-exam-action]');
  const left = exam && exam.submittedAt === null ? remainingMs(exam, Date.now()) : 0;
  if (left) {
    status.textContent = `진행 중인 시험이 있습니다. 답안 ${answeredCount(exam)} / ${exam.items.length}, 남은 시간 ${formatRemaining(left)}`;
    action.textContent = '시험으로 돌아가기';
  } else {
    status.textContent = history.length ? `최근 점수 ${history[0].score}점` : '20문제, 60분 또는 150분';
    action.textContent = '시험 보기';
  }
}
