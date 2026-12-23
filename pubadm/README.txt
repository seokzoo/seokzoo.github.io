행정학 복습 (https://seokzoo.github.io/pubadm/)
================================================
5급 공채 2차 행정학 복습용 정적 웹앱. 빌드 단계와 외부 라이브러리가 없다.

파일
----
  index.html, style.css, app.js   화면
  core.js                         초성 힌트, 주관식 채점, 복습 일정, 출제 순서 (순수 함수)
  fsrs.js                         FSRS-6 알고리즘
  md.js                           답안용 최소 마크다운
  sw.js                           오프라인용 (온라인이면 항상 최신 파일)
  data/01.json ~ 10.json          단원별 문항
  data/exams.json                 2016~2026 기출 원문
  *.test.mjs                      node --test pubadm/core.test.mjs pubadm/data.test.mjs

평가 3단계와 FSRS
-----------------
  어려움 = Again, 익숙함 = Good, 쉬움 = Easy.
  Anki의 Hard는 '맞혔지만 힘들었다'는 뜻이라 간격이 늘어난다. 못 떠올린 문항이 줄어드는 간격을
  받도록 어려움을 Again에 연결했다. OX·주관식은 10분 뒤, 서술형·실전형은 다음 날 다시 나온다.

문항 고치기
-----------
  data/NN.json에서 문항 하나가 한 줄이다. 학습 기록이 id로 연결되므로 기존 id는 바꾸지 말고,
  새 문항은 그 단원의 다음 번호를 쓴다.
    t      ox | short | essay | real
    s      중요도 1~3
    a      ox는 true/false, essay·real은 모범답안
    b, any 주관식 빈칸별 [대표 정답, 허용 답안...], any면 순서 무관. 초성 힌트는 대표 정답에서 만든다
    k      채점 포인트
    exam   기출 "연도-문-소문" (제시문과 배점은 exams.json에서 가져온다)
    p, pt  예상문제의 제시문과 배점
    x      해설
    extra  노트에 없어 보강한 문항

학습 기록
---------
  브라우저 localStorage의 "pubadm.fsrs.v2"에만 저장된다. 설정에서 백업 파일로 내보내고 불러온다.
  쓰던 서술형·실전형 답안은 평가할 때까지 그 탭의 sessionStorage "pubadm.drafts.v1"에 둔다.
  새로고침이나 평가 취소 뒤에도 남지만, 탭을 닫으면 사라지고 백업에도 들어가지 않는다.
