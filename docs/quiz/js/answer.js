/* Compares a written answer with the official one. No DOM, no storage.
 *
 * The result is a hint for self-grading, so the rules prefer "differs" when unsure:
 *   match   - same answer
 *   close   - code output only: right characters, wrong spacing or punctuation
 *   differs - the candidate has to judge
 *   empty   - nothing written
 */

/* Printed output is graded on exact spacing, terms are not. */
export function isCodeOutput(questionText) {
  return /(Java|Python|C) 코드의 실행 결과/.test(questionText);
}

/* "영문 명칭과 의미를 쓰시오": either language alone is half an answer. */
export function asksBothNames(questionText) {
  return /영문 명칭과 의미/.test(questionText);
}

export function compareAnswer(given, official, { exact = false, needsBothNames = false } = {}) {
  if (!given.trim()) return 'empty';
  if (exact) {
    if (outputLines(given) === outputLines(official)) return 'match';
    return fold(given) === fold(official) ? 'close' : 'differs';
  }
  return matchesLoosely(given, official, needsBothNames) ? 'match' : 'differs';
}

function outputLines(text) {
  return text
    .normalize('NFC')
    .replace(/\u00a0/g, ' ')
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter(Boolean)
    .join('\n');
}

/* Case, spacing and list punctuation do not change a term. A gap between two
 * numbers does ("12 3" is not "1 23"), so that one space stays. */
function fold(text) {
  const words = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\.(?!\d)/g, ' ')
    .replace(/[\s,·:;→~/\-–—'"`()[\]{}]+/g, ' ')
    .trim()
    .split(' ');
  return words.reduce((out, word) => out + (/\d$/.test(out) && /^\d/.test(word) ? ' ' : '') + word, '');
}

/* A gloss repeats the term before it: "폭포수(Waterfall)", "XSS (Cross-Site Scripting)".
 * O(n²), V(G), CHECK(AGE >= 18) and P1(0~6) are not glosses; there the inside is the answer. */
const GLOSS = /(?<!(?<![A-Za-z])[A-Za-z])\((?=[^()]*\p{L})([^()=<>]*)\)/gu;
const LABEL = /^\s*([A-Z] -|[^:(]{1,20}:)\s+/;
const SEVERAL_TERMS = /[,/→:;|=+—]|\s[-–]\s/;

/* The question already says "인덱스 유형" or "( ) 이상": the kind alone names the term. */
const KIND = /(?<=\S)\s+(?:인덱스|이상|모델|방법론|테스트)$/;

const withoutGloss = (text) => text.replace(GLOSS, ' ');

/* "폭포수(Waterfall) 모델" accepts itself, "폭포수 모델" and "Waterfall". The name in
 * parentheses stands for the item only when the item is that one term: "Coupling" is half
 * of "결합도(Coupling), 응집도(Cohesion)". */
function acceptedForms(item, needsBothNames) {
  const term = item.replace(LABEL, '');
  if (needsBothNames) return [item, term].map(fold);
  const forms = [item, withoutGloss(item), term, withoutGloss(term), withoutGloss(term).trim().replace(KIND, '')];
  const glosses = [...term.matchAll(GLOSS)];
  if (glosses.length === 1 && !SEVERAL_TERMS.test(withoutGloss(term))) {
    const name = glosses[0][1].split(',')[0].replace(/^또는\s+/, '');
    if (/[A-Za-z]{2}/.test(name)) forms.push(name);
  }
  return forms.map(fold).filter(Boolean);
}

function matchesItem(given, item, needsBothNames) {
  const forms = acceptedForms(item, needsBothNames);
  if (forms.includes(fold(given))) return true;
  /* "폭포수 모델 (Waterfall)": the extra name must belong to the official answer too */
  const extras = [...given.matchAll(GLOSS)].map((m) => fold(m[1]));
  return extras.length > 0
    && forms.includes(fold(withoutGloss(given)))
    && extras.every((extra) => fold(item).includes(extra));
}

const NUMBERED = /(?:^|\s)(?:\((?:\d{1,2}|[가나다라마바사아자차카타파하])\)|[①-⑳]|\d{1,2}[.)](?=\s))/;

function splitItems(text) {
  const parts = NUMBERED.test(text) ? text.split(new RegExp(NUMBERED, 'g')) : text.split(/\r?\n/);
  return parts.map((part) => part.trim()).filter(Boolean);
}

/* "(2) A (2) B (3) C" is not "(1) A (2) B (3) C". Only digits are compared: a list may
 * also be written without numbers, or with 1, 2, 3 where the paper has (가), (나), (다). */
function hasOtherNumbers(given, official) {
  const [mine, theirs] = [given, official].map((text) =>
    [...text.matchAll(new RegExp(NUMBERED, 'g'))].map((m) => m[0].normalize('NFKC').replace(/\D/g, '')));
  return mine.length === theirs.length && theirs.every(Boolean) && mine.every(Boolean) && mine.join() !== theirs.join();
}

/* Every item of the official answer has to be there. A shorter form counts for its own
 * item only, never for the whole answer. */
function matchesLoosely(given, official, needsBothNames) {
  if (fold(given) === fold(official)) return true;
  if (hasOtherNumbers(given, official)) return false;
  const expected = splitItems(official);
  const items = splitItems(given);
  if (expected.length === 1) return matchesItem(items.join(' '), expected[0], needsBothNames);
  if (!needsBothNames && fold(items.join(' ')) === fold(expected.map(withoutGloss).join(' '))) return true;
  const lines = given.split(/\r?\n/).filter((line) => line.trim());
  return [items, lines].some(
    (list) => list.length === expected.length && list.every((item, i) => matchesItem(item, expected[i], needsBothNames))
  );
}
