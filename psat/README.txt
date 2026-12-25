PSAT 학습 센터 (https://seokzoo.github.io/psat/)
================================================
5급 공채 PSAT 준비용 정적 웹앱: 헌법 기출 풀이 + 자료해석 계산 연습. 외부 라이브러리가 없다.

파일
----
  index.html, style.css      화면 틀
  app.js                     화면 전환, 퀴즈 진행, 단축키, 기록
  store.js                   IndexedDB (history 점수, wrong_answers 오답, attempts 문제별 풀이)
  constitution.js, data.js   헌법 문제 (data.js는 연도별 *_헌법.json을 묶은 것)
  10_19_prob.json            10_19 기출/연습 170문항
  sw.js                      오프라인용 (온라인이면 항상 최신 파일). 파일을 추가하면 FILES에도 추가한다.
  calc/kinds.js              유형 목록, 목표 시간, 섞는 비율, 난이도 조절 규칙
  calc/generate.js           문제 생성기, 정답 계산(solve), 번호 세트
  calc/number.js             수식 계산(정확한 분수)·렌더링, "뻔한 문제" 판정 함수
  calc/explain.js            어림산 해설
  calc/exam.js               10_19 문제와 예전 오답 기록을 현재 형식으로 변환
  calc/view.js               계산 문제 화면
  calc/calc.test.mjs         node --test psat/calc/calc.test.mjs

자료해석 유형
-------------
  대소 비교(분수, 곱셈, 다항 덧셈, 증가율, 가중 평균, 기준값·혼합식) / 최댓값·순위 / 증감 추이 / 표 빈칸

문제 생성 원칙
--------------
  1. 두 값의 차이를 먼저 정하고(레벨이 정함, Lv 1 약 12% ~ Lv 10 약 0.5%) 숫자를 역산한다.
     숫자를 먼저 무작위로 뽑으면 95% 이상이 한눈에 풀리는 문제가 된다.
  2. 우열이 바로 보이는 문제(분자는 크고 분모는 작음, 한쪽만 1보다 큼 등)와 맨 앞자리 어림으로
     풀리는 문제(digitsNeeded < 2)는 버린다.
  3. 정답은 화면에 보이는 수식을 다시 계산해서 정한다. 생성 과정에서 정답을 따로 적지 않는다.
  4. 대소 비교의 정답은 > 또는 <, 증감 추이의 정답은 + 또는 −뿐이다. 두 값이 같은 문제는 내지 않는다.
  5. 다항 덧셈은 4~6개 항의 합과 한 수를 비교한다(generate.js SUM_TERMS). 합끼리는 비교하지 않는다.
  6. 가중 평균은 값 2개의 가중 평균과 기준값을 비교한다(generate.js WAVG_VALUES). 두 값은 기준값의
     위아래에 하나씩 있고, 난이도는 "기준값과의 편차를 가중합했을 때 상쇄되지 않고 남는 비율"로
     정한다(generate.js wavgBalance). 10_19 세트에서 같은 꼴인 문제(16번, 값 3개)도 이 유형으로
     분류한다(exam.js classify).

난이도
------
  유형별 연습: 정답률 80% 부근을 유지하도록 유형마다 자동 조절한다(kinds.js updateSkill).
    목표 시간 안에 맞히면 오르고, 늦게 맞히면 그대로, 틀리면 내려간다.
  번호 세트: 난이도가 Lv 3 → 8로 고정이고 같은 번호는 항상 같은 문제다. 점수 비교는 세트로 한다.
    문제는 번호에서 계산되므로 generate.js의 생성 규칙을 바꾸면 세트 내용도 바뀐다.

유형을 추가하려면
----------------
  kinds.js의 KINDS와 GROUPS에 등록 → generate.js의 MAKERS에 생성 함수 추가 → explain.js에 해설 추가
  → 화면이 다르면 view.js의 byKind에 추가 → calc.test.mjs 실행.
  대소 비교는 { left, right, data }만 돌려주면 정답·화면은 공통 코드가 처리한다.
