/* Runs the code printed in each question and compares the real output with the 정답 box.
 * Needs java, python3, a C compiler and nothing else; a missing tool is reported and fails.
 *   npm run verify:answers
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compareAnswer } from '../js/answer.js';
import { allQuestions } from './pages.js';

const RUNNERS = {
  Java: { file: 'Main.java', steps: [['javac', '-d', '.', 'Main.java'], ['java', '-cp', '.', 'Main']] },
  Python: { file: 'main.py', steps: [['python3', '-I', 'main.py']] },
  C: { file: 'main.c', steps: [['cc', '-w', '-o', 'main', 'main.c'], ['./main']] }
};

let failed = 0;
let checked = 0;
for (const { deck, q, text, code, answer } of allQuestions()) {
  const language = (text.match(/(Java|Python|C) 코드의 실행 결과/) || [])[1];
  if (!language) continue;
  const { file, steps } = RUNNERS[language];
  const cwd = mkdtempSync(join(tmpdir(), 'eip-quiz-'));
  writeFileSync(join(cwd, file), code.trim() + '\n');
  let result;
  for (const [command, ...args] of steps) {
    result = spawnSync(command, args, { cwd, encoding: 'utf8', timeout: 20_000 });
    if (result.status !== 0) break;
  }
  checked++;
  const problem = result.status !== 0
    ? (result.error?.message || result.stderr).trim()
    : compareAnswer(answer, result.stdout, { exact: true }) !== 'match' && `prints ${JSON.stringify(result.stdout)}, page says ${JSON.stringify(answer)}`;
  if (!problem) continue;
  failed++;
  console.error(`FAIL ${deck} ${q}: ${problem}`);
}
console.log(`${checked - failed} of ${checked} code answers match the real output`);
process.exitCode = failed ? 1 : 0;
