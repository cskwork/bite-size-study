# 정보처리기사 실기 퀴즈

12개 과목 130문제를 풀고, 답을 쓰고, 스스로 채점하는 정적 웹사이트입니다. 빌드 과정과 외부 패키지가 없습니다.

## 실행과 검사

```bash
npm start                # http://127.0.0.1:4340
npm test                 # 규칙과 문제 데이터 검사 (Node 22 이상)
npm run verify:answers   # 코드 문제 38개를 실제로 실행해 정답과 비교 (java, python3, cc 필요)
```

ES 모듈을 쓰므로 파일을 직접 열지 말고 서버로 열어야 합니다.

## 구조

| 위치 | 역할 |
|---|---|
| `java.html` 등 과목 페이지 12개 | 문제, 정답, 해설 원본. 다른 곳에 복사본이 없습니다. |
| `js/progress.js`, `js/answer.js`, `js/exam.js`, `js/catalog.js` | 채점 기록, 답안 비교, 시험, 과목 목록 규칙. DOM과 저장소를 쓰지 않습니다. |
| `js/storage.js` | localStorage를 읽고 쓰는 유일한 모듈 |
| `js/questions.js` | 과목 페이지에서 문제를 읽어 시험과 오답 노트에 전달 |
| `js/ui/`, `js/pages/` | 화면 부품과 페이지별 동작 |
| `sw.js` | 오프라인 캐시. 페이지나 모듈을 추가하면 목록에 넣고 `CACHE_NAME`을 올립니다. |

## 저장 형식

- `eip-quiz:v1`: 과목별 채점(`decks`), 쓴 답(`answers`), 마지막으로 푼 문제(`last`). `answers`가 없는 이전 기록도 그대로 읽습니다.
- `eip-quiz:exam:v1`: 진행 중이거나 채점 중인 시험 하나(`exam`)와 최근 점수 10개(`history`).
