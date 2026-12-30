헌법 읽기 (https://seokzoo.github.io/learn_constitution/)
========================================================
5급 공채 1차 헌법을 처음부터 끝까지 읽어서 배우는 정적 웹앱(PWA). 빌드 단계와 외부 라이브러리가 없다.
문제 풀이는 넣지 않는다(기출은 /psat). 읽은 곳은 이 기기의 localStorage에만 저장된다.

파일
----
  index.html, style.css, app.js   화면, 단축키, 이어읽기, 찾기
  parse.js                        단원 글을 화면용으로 바꿈 (순수 함수)
  guides.js                       움직이는 그림 8종을 그림
  guide-data.js, g1.js ~ g4.js    그림의 내용
  sw.js, manifest.json, icons/    설치와 오프라인
  version.mjs                     올리기 전에 실행. sw.js의 파일 목록과 지문을 채움
  data/01.txt ~ 41.txt            단원 글
  data/constitution.json          헌법 조문
  data/toc.json, data/exam.json   차례, 기출 250문항이 어느 절에서 풀리는지
  data.test.mjs                   node --test learn_constitution/data.test.mjs

고치고 올리는 순서
------------------
  1. data/NN.txt를 고친다. (.md로 두면 Quartz가 페이지로 바꾸므로 .txt다)
  2. node learn_constitution/version.mjs
  3. node --test learn_constitution/data.test.mjs
  4. main에 올리면 자동으로 배포된다. 설치된 앱은 다음에 열 때 새 내용을 받는다.
  2번을 빼먹으면 설치된 앱이 옛 글을 계속 보여 준다. 3번이 그것을 잡아낸다.

단원 글의 형식
--------------
  # 단원 제목
  ~ 한 줄 소개
  ## [절id] 절 제목 | a=1,2,전문     a= 는 조문 색인. 절id는 읽은 기록과 연결되므로 바꾸지 않는다
  문단, "- 목록", "1. 목록", "| 표 |", "### 소제목"
  >> 12-3                            헌법 조문을 그대로 보여 줌 (>> 12-1,3  >> 부칙1  >> 전문)
  >| 국회법 제73조 제1항 | 문구      법률 문구
  !! 그림id
  @@ 번호 | 이름 | 결론 | 2004. 10. 21.   판례 상자. 다음 줄부터 본문, @@ 로 닫음
  :: 요약  (함정, 개정)              - 목록을 적고 :: 로 닫음
  글 안: **강조**, 헌법 제12조 제3항(조문 창), [[2004헌마554]], [[번호|글자]], [[#절id|글자]]

판례의 결론은 주문대로 적는다(위헌, 헌법불합치, 기각, 인용 …).
법령은 2026년 12월, 판례는 2026년 12월 23일 선고분까지 반영했다.
