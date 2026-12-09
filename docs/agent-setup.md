# 디자인 빌리지 웹판 QA
- P0: `node tools/qa.js p0`로 초기화와 결정론적 전체 경기 확인. 브라우저에서는 로컬에서 메인 → 디자인 빌리지 → 2인+봇 시작 → 첫 배치/경매 → 턴 넘기기·새로고침 복원. 온라인 방 및 실제 배포는 이 테스트 범위가 아니다.
- P1: `node tools/qa.js p1`로 2~4인 일반·숙련 72경기와 학교·묘지 점수 확인. 휴대폰 크기에서는 360×800, 점수 미리보기와 실제 정산 일치 확인.
- 변경 파일에 따른 선택: `node tools/qa.js affected origin/main HEAD`. `affected HEAD`는 커밋하지 않은 변경 기준.
- `node tools/qa.js perf`는 4인 숙련 seed 2로 실제 엔진 함수 newGame/botStep/apply CPU 시간 평균과 p95를 기록한다. 렌더 전후는 같은 PC·브라우저·창 크기·입력으로 Chrome Performance에서 별도 측정: 평균 FPS=1000/평균 프레임 ms, 1% low=1000/가장 느린 1%의 평균 프레임 ms. 빌드와 날짜를 기록한다. CPU 프로파일은 렌더 FPS가 아니다.
- 보스/전투는 해당 없음. 배치 점수와 시민 가동 점수를 플레이어가 구분하는지는 별도 관찰로 검증한다.
