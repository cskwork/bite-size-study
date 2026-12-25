import test from 'node:test';
import assert from 'node:assert/strict';
import { asksBothNames, compareAnswer, isCodeOutput } from '../js/answer.js';

const exact = { exact: true };

test('code output must match spacing and lines', () => {
  assert.equal(compareAnswer('Parent\nChild\n', 'Parent\nChild', exact), 'match');
  assert.equal(compareAnswer('10 50 30', '10 50 30 ', exact), 'match');
  assert.equal(compareAnswer('Parent Child', 'Parent\nChild', exact), 'close');
  assert.equal(compareAnswer('[5,4,2]', '[5, 4, 2]', exact), 'close');
  assert.equal(compareAnswer('parent\nchild', 'Parent\nChild', exact), 'close');
  assert.equal(compareAnswer('       3.1', '\u00a0'.repeat(7) + '3.1', exact), 'match');
  assert.equal(compareAnswer('Child', 'Parent\nChild', exact), 'differs');
});

test('terms accept case, spacing and either language', () => {
  const official = '폭포수(Waterfall) 모델';
  for (const given of ['폭포수 모델', '폭포수모델', 'waterfall', 'Waterfall', '폭포수 모델 (Waterfall)']) {
    assert.equal(compareAnswer(given, official), 'match', given);
  }
  assert.equal(compareAnswer('나선형 모델', official), 'differs');
  assert.equal(compareAnswer('폭포수 모델 (Spiral)', official), 'differs');
});

test('numbered answers are compared item by item', () => {
  const official = '(1) Singleton\n(2) Factory Method\n(3) Adapter';
  assert.equal(compareAnswer('singleton\nfactory method\nadapter', official), 'match');
  assert.equal(compareAnswer('1) singleton 2) factory method 3) adapter', official), 'match');
  assert.equal(compareAnswer('① singleton ② adapter ③ factory method', official), 'differs');
  assert.equal(compareAnswer('singleton\nadapter', official), 'differs');
  assert.equal(compareAnswer('(2) Singleton (2) Factory Method (3) Adapter', official), 'differs');
  assert.equal(compareAnswer('1. Singleton\n2. Factory Method\n3. Adapter', official), 'match');
  assert.equal(compareAnswer('1. 객체\n2. 생명선', '(가) 객체(Object)\n(나) 생명선(Lifeline)'), 'match');
});

test('one part of a multi-part answer is not the answer', () => {
  const methods = '(1) 폭포수(Waterfall) 모델\n(2) 나선형(Spiral) 모델';
  assert.equal(compareAnswer('Spiral', methods), 'differs');
  assert.equal(compareAnswer('Waterfall\nSpiral', methods), 'match');
  assert.equal(compareAnswer('폭포수 모델\nSpiral', methods), 'match');
  assert.equal(compareAnswer('폭포수 모델 나선형 모델', methods), 'match');
  assert.equal(compareAnswer('폭포수(Spiral) 모델\n나선형(Waterfall) 모델', methods), 'differs');

  const pairs = '(1) 결합도(Coupling), 응집도(Cohesion)\n(2) ① 스탬프(Stamp) ② 제어(Control)';
  assert.equal(compareAnswer('Coupling\nStamp\nControl', pairs), 'differs');
  assert.equal(compareAnswer('결합도, 응집도\nStamp\nControl', pairs), 'match');
  assert.equal(compareAnswer('Singleton', '싱글톤(Singleton) - 생성 패턴'), 'differs');
  assert.equal(compareAnswer('객체\nLifeline', '(가) 객체(Object)\n(나) 생명선(Lifeline)'), 'match');
});

test('parentheses that hold the answer itself are never dropped', () => {
  const official = '(1) O(n²)  (2) O(log n)';
  assert.equal(compareAnswer('O(n²)\nO(log n)', official), 'match');
  for (const given of ['log n', 'O\nO', 'O O', 'O(n)\nO(n)']) assert.equal(compareAnswer(given, official), 'differs', given);
  assert.equal(compareAnswer('CHECK', 'CHECK(AGE >= 18)'), 'differs');
});

test('a question that asks for the English name and the meaning needs both', () => {
  const needsBothNames = asksBothNames('ACID에 대해 각각의 영문 명칭과 의미를 쓰시오.');
  assert.ok(needsBothNames);
  const official = 'A - 원자성(Atomicity)\nC - 일관성(Consistency)';
  assert.equal(compareAnswer('원자성\n일관성', official, { needsBothNames }), 'differs');
  assert.equal(compareAnswer('Atomicity\nConsistency', official, { needsBothNames }), 'differs');
  assert.equal(compareAnswer('원자성(Atomicity)\n일관성(Consistency)', official, { needsBothNames }), 'match');
});

test('numbers never run together', () => {
  assert.equal(compareAnswer('3 1 2 5 8', '3, 1, 2, 5, 8'), 'match');
  assert.equal(compareAnswer('1, 23', '12, 3'), 'differs');
  assert.equal(compareAnswer('55', '5.5'), 'differs');
});

test('blank input is empty and odd input does not throw', () => {
  assert.equal(compareAnswer(' \n ', 'x'), 'empty');
  for (const given of ['(((', '①②③', '(1)', '...', '\\d+$&', 'ㅎ'.repeat(2000)]) {
    assert.equal(compareAnswer(given, '(1) A (2) B'), 'differs', given);
    assert.equal(compareAnswer(given, 'A', exact), 'differs', given);
  }
});

test('only program output questions are exact', () => {
  assert.ok(isCodeOutput('다음 C 코드의 실행 결과를 쓰시오.'));
  assert.ok(!isCodeOutput('다음 SQL문의 실행 결과를 쓰시오.'));
});

test('the kind the question already names may be left out, the term may not', () => {
  const official = '(1) B+Tree(B플러스 트리) 인덱스\n(2) 해시(Hash) 인덱스\n(3) 클러스터드(Clustered) 인덱스';
  assert.equal(compareAnswer('B+Tree\n해시\n클러스터드', official), 'match');
  assert.equal(compareAnswer('B-Tree\n해시\n클러스터드', official), 'differs');
  assert.equal(compareAnswer('인덱스\n해시\n클러스터드', official), 'differs');
});
