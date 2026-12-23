/* The only module that touches localStorage. When the browser refuses, data stays in
 * memory for this visit and the page says so. */
import { normalizeProgress, migrateLegacy } from './progress.js';
import { readExam } from './exam.js';
import { showNotice } from './ui/notice.js';

export const PROGRESS_KEY = 'eip-quiz:v1';
export const EXAM_KEY = 'eip-quiz:exam:v1';
const LEGACY_KEYS = { sql: 'sql-quiz-progress', python: 'python-quiz-progress' };

const memory = new Map();

function readJson(key) {
  if (memory.has(key)) return memory.get(key);
  let text;
  try {
    text = window.localStorage.getItem(key);
  } catch {
    memory.set(key, null);
    showNotice('이 브라우저에서는 기록을 저장할 수 없어요. 페이지를 닫으면 기록이 사라집니다.');
    return null;
  }
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null; /* damaged record: start over instead of blocking the page */
  }
}

function writeJson(key, value) {
  if (memory.has(key)) {
    memory.set(key, value);
    return;
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    memory.set(key, value);
    showNotice('기록을 저장하지 못했어요. 저장 공간을 확인해 주세요. 이 페이지를 닫기 전까지만 기록이 유지됩니다.');
  }
}

export function loadProgress() {
  return normalizeProgress(readJson(PROGRESS_KEY));
}

/* Reads, changes and writes in one step so another tab's grades are not overwritten. */
export function updateProgress(change) {
  const data = loadProgress();
  change(data);
  writeJson(PROGRESS_KEY, data);
  return data;
}

export function migrateLegacyProgress() {
  if (Object.keys(LEGACY_KEYS).every((deck) => loadProgress().migrated[deck])) return;
  const legacy = Object.fromEntries(Object.entries(LEGACY_KEYS).map(([deck, key]) => [deck, readJson(key)]));
  updateProgress((data) => migrateLegacy(data, legacy));
}

export function loadExams() {
  const raw = readJson(EXAM_KEY) || {};
  const history = (Array.isArray(raw.history) ? raw.history : []).filter(
    (entry) => entry && Number.isFinite(entry.startedAt) && Number.isFinite(entry.score)
  );
  return { exam: readExam(raw.exam), history };
}

export function updateExams(change) {
  const data = loadExams();
  change(data);
  writeJson(EXAM_KEY, data);
  return data;
}
