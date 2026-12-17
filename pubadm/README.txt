행정학 복습 (5급 2차 행정학 논술 대비) - FSRS 간격 반복
=========================================================

URL: https://seokzoo.github.io/pubadm/

노션 "행정학 단권화"의 '행정의 기초적 이해' ~ '전자정부와 디지털플랫폼정부' 10개 단원
(+ 보조: 예비순환 리마인드)을 지식 트리로 만들고, 트리의 노드마다 카드를 달아
FSRS로 복습 일정을 잡는 정적 앱. 서버·API 키 없음. 학습 기록은 브라우저 localStorage.

Files
-----
  index.html, style.css, app.js   UI (vanilla JS 모듈, 외부 라이브러리 없음)
  fsrs.js                         FSRS-5 스케줄러 (순수 ES 모듈, 기본 가중치 = ts-fsrs FSRS-5 기본값)
  deck.js                         자동 카드 생성(목차 복원·위치 찾기), 학습 순서, 큐, 키워드 채점
  fsrs.test.mjs, deck.test.mjs    node --test pubadm/fsrs.test.mjs pubadm/deck.test.mjs
  tools/sync_notion.mjs           노션 공개 페이지 → data/notion.json (블록 트리)
  tools/build.mjs                 notion.json + cards/*.json → tree.json, cards.json, outline/*.txt
  tools/lint_cards.mjs            카드 품질 점검(중복 질문, 키워드-정답 불일치 등, 참고용)
  HANDOFF.txt                     다른 과목에 같은 서비스를 만들 때의 안내
                                  + 커버리지 검사 (--missing: 카드 없는 노드 목록)
  tools/serve.mjs                 로컬 미리보기: node pubadm/tools/serve.mjs → http://127.0.0.1:8765/pubadm/
  data/cards/NN.json              직접 작성한 카드 (단원별)
  data/outline/NN.txt             노드 id가 붙은 단원 개요 (카드 작성용)

노션이 바뀌었을 때
------------------
  node pubadm/tools/sync_notion.mjs
  node pubadm/tools/build.mjs --missing
  노드 id = 노션 블록 id 끝 12자리라서, 노션에서 문장을 고쳐도 카드와 학습 기록은 유지된다.
  블록을 지우고 새로 만들면 id가 바뀌므로 build가 "unknown node"로 알려 준다.
  node pubadm/tools/build.mjs --check 3   3단원 카드 파일만 검사(아무것도 쓰지 않음). 미커버 노드가 있거나
                                          카드에 문제가 있으면 exit 1.

카드 형식 (data/cards/NN.json)
------------------------------
  { "id": "u01-001",            고정 id (학습 기록의 키, 바꾸지 말 것)
    "node": "c35aaad8e463",     붙일 트리 노드
    "covers": ["..."],          (선택) 같이 다루는 인접 노드 — 커버리지 계산에 포함
    "type": "recall" | "ox" | "essay",
    "kind": "정의/비교/사례/학자/쟁점/한계·개선/답안 설계 …",
    "prompt": "...",
    "answer": "모범답안" (ox는 true/false),
    "keywords": ["채점 체크리스트", ...]   (ox는 없음, 대신 "explain")
  }
  자동 카드: 자식 2개 이상인 노드마다 "목차 복원"(6개씩 분할), 절(level 3)마다 "위치 찾기".

학습 규칙
---------
  - 새 카드는 트리 순서. 목차·위치 카드는 그 하위 내용 카드 뒤에 나온다.
  - 하루는 오전 4시에 넘어간다. 학습 단계 1분 → 10분, 재학습 10분.
  - 같은 노드의 직접 작성 카드는 하루에 하나만(형제 묻어두기).
  - 서술형은 키워드 체크 비율로 평가 추천(90%↑ 쉬움, 70%↑ 알맞음, 40%↑ 어려움, 그 아래 다시).
    OX: 오답=다시, 정답+헷갈림=어려움, 정답=알맞음. 위치: 마지막 단계만 틀리면 어려움.
  - 복습 로그(카드, 평가, 시각, 이전 상태, 경과 시간)를 저장해 두어 나중에 FSRS 가중치 최적화에 쓸 수 있다.
