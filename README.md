# ROUTE

시간, 교통비, 체력을 관리하며 목적지까지 이동하는 웹 경로 퍼즐 게임입니다. 도보·버스·지하철을 조합하고, 플레이한 경로를 서버가 계산한 기준 경로와 비교할 수 있습니다.

## ROUTE · INFINITY 미리보기

Windows x64에서는 [Releases](https://github.com/Gyu-MinKim/ROUTE/releases)에서 `ROUTE-INFINITY-win-x64.zip`을 받아 압축을 모두 푼 다음 `PLAY.cmd`를 실행하세요. Node.js와 실행에 필요한 패키지가 들어 있습니다. 플레이 중에는 실행 창을 열어 두세요.

소스에서 실행할 때는 Node.js 24와 npm을 사용합니다.

```bash
npm ci
npm run infinity
```

[ROUTE 홈](http://127.0.0.1:43761/)에서 **무한 모드**를 누르면 INFINITY로 들어갑니다. 미리보기는 이 컴퓨터에서만 열립니다. 포트를 바꾸려면 `ROUTE_PREVIEW_PORT`를 설정하세요.

- **일반 도전·일일 도전**에서는 구간을 통과하며 보상과 다음 지구를 선택합니다. 진행 상황과 도감, 기록을 이 컴퓨터에 저장합니다. 일일 도전은 한국 시간 자정에 바뀝니다.
- [지구 체험](http://127.0.0.1:43761/scenic.html)에서는 6개 지구와 20개 지형을 골라 플레이할 수 있습니다. [중앙지구 서문 → 시청](http://127.0.0.1:43761/central/)은 한 구간짜리 수작업 지도입니다. 일반 도전에서는 서버가 생성한 지구, 역, 도로의 연결과 종류가 일치하면 등록한 원화와 도로 좌표를 함께 불러옵니다. 일치하는 원화가 없으면 지형과 건물부터 그립니다.
- 지구 체험은 본편 기록과 순위에 반영되지 않습니다. 서버를 종료하면 체험 진행이 사라집니다. 일부 지형과 건물 배치는 작업 중입니다.

## 기존 서버 실행

기존 서버는 Node.js 18 이상에서 실행할 수 있습니다. SQLite 저장과 INFINITY에는 Node.js 24를 사용하세요.

```bash
npm ci
npm start
```

브라우저에서 [localhost:3000](http://localhost:3000)을 엽니다. `PORT` 환경 변수로 포트를 변경할 수 있으며, 별도 API 키나 데이터베이스 설정은 필요하지 않습니다.

기존 서버에 INFINITY를 연결하려면 `ROUTE_INFINITY_ENABLED=1`을 설정합니다. 지구 체험은 `ROUTE_INFINITY_SAMPLES=1`로 추가할 수 있습니다. 미리보기와 같은 밸런스는 `ROUTE_INFINITY_BALANCE=trial-1`입니다. HTTPS 프록시 뒤에서 실행할 때는 `ROUTE_INFINITY_ORIGIN`에 브라우저가 사용하는 정확한 출처를 지정하세요.

운영에서는 `ROUTE_BIND_HOST=127.0.0.1`로 설정하고 HTTPS 프록시를 통해 접속합니다. `ROUTE_DB`는 교체할 소스 폴더 밖의 전용 SQLite 파일로 지정합니다. 최초 실행 시 이전 ROUTE의 기록이 별도 경로에 있다면 `ROUTE_LEGACY_HISTORY`에 기존 JSON의 절대 경로를 지정합니다. 한 번 가져온 기록은 서버가 재시작돼도 중복 등록되지 않습니다. 운영에서는 `ROUTE_INFINITY_SAMPLES=0`을 사용합니다.

INFINITY의 원화 목록에는 6개 지구에서 30개씩 선정한 180판과 기존 원화 17판이 있습니다. 서버에서 정한 역의 상대 위치와 지상 도로의 양 끝, 도로 종류와 경계 횡단이 일치하는 원화를 고릅니다. 지도 전체의 좌우 또는 상하 반전과 간선 번호 차이를 보정하며, 비밀 노선은 현재 판의 양 끝 역에 표시합니다. 현재 판에 필요한 좌표와 그림만 내려받습니다. 지도의 선택과 판정은 서버가 담당합니다. 원화 목록이 플레이 순서나 특정 지도 출현을 보장하지는 않습니다. 지구 체험과 일반 도전의 저장소는 분리됩니다.

```bash
npm test
```

테스트는 DOM·Express 연동 검사와 Node 테스트를 실행합니다. 화면 흐름, 라운드 생성, 이동 규칙, 재도전과 캠페인 연동을 확인합니다. 실제 브라우저의 화면 배치와 터치 조작은 별도로 확인해야 합니다.

## AI ROUTE COACH

Gemini 피드백에는 Node.js 22 이상이 필요합니다. 프로젝트 루트에서 `GEMINI_API_KEY`와 `GEMINI_MODEL`을 서버 환경 변수로 설정하거나 루트의 `.env`에 두 값을 설정합니다. 설정이 없거나 모델 응답을 받지 못하면 결과 화면에 기본 피드백이 표시됩니다.

라운드 종료 후 서버 세션의 실제 이동 기록으로 코칭을 생성합니다. Gemini Structured Output의 JSON Schema와 서버 검증을 통해 `feedback`에 `{ evaluation, comparison, tip }` 문자열 세 항목을 반환하며, 기본 피드백도 같은 형식입니다. 결과 패널과 모달에서 플레이 평가, 최적 경로와의 비교, 다음 플레이 TIP을 나누어 표시합니다. `source`는 `gemini` 또는 `fallback`이며 작은 보조 문구로 구분합니다.

Gemini 요청의 제한 시간은 20초(브라우저는 25초)입니다. 기존 8초 설정은 Gemini의 최소 10초 deadline보다 짧아 400 오류가 발생했습니다. `[ROUTE COACH]` 서버 로그에서 환경변수 설정 여부, 모델, 요청 식별자, 소요 시간과 성공 또는 fallback 사유를 확인할 수 있습니다. `gemini_not_configured`, `timeout`, `upstream_rate_limit`, `model_or_endpoint_not_found`, `gemini_invalid_json`, `gemini_invalid_schema`, `local_rate_limit` 등으로 원인을 구분하며 키, 원문 오류, 요청/응답 본문은 기록하지 않습니다. 완료된 세션은 동시·반복 요청을 한 번의 생성으로 공유하고, 기본 피드백도 캐시하므로 설정을 고친 뒤에는 새 라운드에서 확인합니다.

## 실제 지도 모드

라운드 종료 후 실제 지도에서 경로를 보려면 실행할 사이트를 등록한 카카오맵 **JavaScript 키**를 서버 환경 변수 `KAKAO_MAP_JS_KEY`로 설정합니다. 이 값은 브라우저에 전달됩니다. REST API 키와 관리자 키는 사용하지 마세요. 교통 구간 데이터와 역 좌표는 SDK 없이도 사용할 수 있습니다.

저장소에 포함된 지하철·버스·도보 공개 자료로 실제 지도 모드를 준비할 수 있습니다. 프로젝트 루트의 Git Bash에서 실행합니다.

```sh
npm ci
node tools/buildCommuteCatalog.cjs
npm run data:check && ROUTE_GRAPH_MODE=subway npm start
```

카탈로그 생성기는 공개 철도 자료와 [서울시 버스 구간 자료](source/seoulWeekdayBus.json)를 방향별 이동 데이터로 합칩니다. 사용 가능한 별도 관측 파일이 있다면 생성 전에 `data/verifiedSegments.json`에 두면 됩니다. [보행 자료](source/seoulPedestrianRoutes.json)는 OpenStreetMap 보행 네트워크에서 역 사이 경로를 계산한 결과입니다. 신규 구간은 보행망 경로 거리와 초당 1.25m를 기준으로 시간을 추정합니다. 기존 광운대역 주변 표본은 [OSRM 보행 경로](https://routing.openstreetmap.de/about.html)의 추정치를 유지합니다. 원천 데이터와 파생 보행 자료에는 [© OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright)이 적용됩니다.

카탈로그에는 양방향 도보 경로가 확보된 간선만 포함합니다. 철도 연결과 석계역·광운대역 연결을 우선 유지합니다. 그 외에는 역마다 도보가 짧은 두 연결과 버스가 가장 빠른 연결을 골라 합칩니다. 다른 역에서 고른 연결도 같은 간선으로 합쳐집니다. 도보 선택 가능 여부는 라운드의 남은 시간과 체력으로 판정합니다.
배포 서버에서는 완성된 `data/commuteSegments.json`을 설치하거나 `ROUTE_SEGMENTS_FILE`에 읽기 전용 카탈로그의 절대경로를 지정할 수 있습니다.

버스는 [서울시 정류장 간 평균 운행시간](https://data.seoul.go.kr/dataList/OA-21217/A/1/datasetView.do)의 2026년 11월 9~13일 08시대 값을 사용합니다. [정류장 좌표](https://data.seoul.go.kr/dataList/OA-15067/S/1/datasetView.do)를 이용해 각 정류장을 약 250m 이내의 가장 가까운 게임 역에 연결합니다. 약 3km 이내 역 쌍에서 정류장 순서가 연속된 직행 기록을 사용합니다. 세 날짜 이상 기록이 있는 노선 중 관측일이 많은 후보를 우선하고, 관측일 수가 같으면 평균 탑승시간이 짧은 후보를 고릅니다. 노선 ID와 유형은 [노선 ID 파일](https://data.seoul.go.kr/dataList/OA-15262/A/1/datasetView.do)과 [노선 기본정보](https://data.seoul.go.kr/dataList/OA-15066/F/1/datasetView.do)를 대조합니다.

정류장 간 원본 수치는 인접 정류장 값의 규모를 근거로 초 단위로 해석했습니다. 승차 전 도보와 하차 후 도보는 각각 게임용 3분입니다. 승차 대기와 실제 지연 여부는 기록에 포함되지 않습니다. 지하철은 표준 운행시간을 사용하며, 레벨별 이벤트 보정은 플레이 중 적용합니다.

공개 자료만 사용한 별도 배포 파일은 `node tools/buildCommuteCatalog.cjs --public-only`로 생성합니다. 결과 파일은 `data/commuteSegments.public.json`이며 `ROUTE_SEGMENTS_FILE`에 지정하면 됩니다. 팀원은 이 생성 파일 대신 Git에 포함된 원본 데이터와 위 기본 실행 절차를 받아 같은 내용을 생성할 수 있습니다.

## 주요 기능

- 15개 레벨, 상황별 캠페인 3종, 일주일 등교, 라운드형 무한 모드.
- 시간·교통비·체력 제약과 환승 요금 규칙.
- 교통 지연·운행 중단 사건, 선택 경유 미션과 결과 이야기.
- 도착·추가 목표·자원 절약을 평가하는 레벨별 별점.
- 같은 지도 재도전, 내 경로와 기준 경로 비교, 경로 재생.
- 모바일 화면, 키보드 선택, 다크 모드, 애니메이션 줄이기.

ROUTE에서는 인접 역을 선택하고 수단 카드를 누르면 바로 이동합니다. INFINITY에서는 수단을 고르고 이동을 확정합니다. 이동은 되돌릴 수 없으며 생각하는 동안에는 게임 시간이 줄어들지 않습니다.

## 기술 구성

| 구분 | 사용 기술 |
| --- | --- |
| 화면 | HTML, CSS, Vanilla JavaScript, Canvas 2D, SVG, Kakao Maps SDK |
| 서버·통신 | Node.js, Express 5, Fetch API, JSON REST API |
| 경로 탐색 | 최소 힙을 이용한 다익스트라 기반 상태 확장 탐색 |
| 저장 | SQLite, 브라우저 localStorage·sessionStorage, 서버 메모리 |
| 테스트 | LinkeDOM, Node.js assert |

별도 프런트엔드 빌드 과정은 없습니다.

## 파일 구조

```text
server.js              # API, 세션 관리, 이동·결과 판정
lib/engine.js          # 지도 생성, 이동 규칙, 경로 탐색
lib/infinity/          # INFINITY 지구 생성, 이동·보상 판정, 진행 저장
lib/db/                # 게스트, 프로필, 도전과 통계
engine/infinity/       # 선택형 도시 배치 모듈의 Rust 원본
routes.json            # 교통수단, 레벨, 캠페인 설정
public/                # 화면 HTML, CSS, 클라이언트 JavaScript
tests/                 # 화면·API 연동 테스트
docs/                  # 발표자 가이드, 기술·데이터 구조 설명
package.json           # 실행 명령과 의존성 정의
package-lock.json      # 설치 의존성 버전 고정
source/                # 공개 버스·보행 자료와 출처
data/                  # 역망·철도 원본, 생성 카탈로그, 종료 결과 기록
```

## 한 라운드의 흐름

1. 기본 모드는 게임용 격자를 만들고, 실제 지도 모드는 저장된 철도·버스·도보 간선에서 광운대역 주변의 일부 역을 골라 지도를 구성합니다. 두 지도는 같은 라운드 상태를 사용합니다. 플레이는 게임 지도에서 하고, 라운드가 끝나면 지도 전환 버튼으로 실제 지도를 열어 카카오맵 위에서 최적 경로와 내 경로를 비교하거나 최적 경로 재생을 볼 수 있습니다.
2. 서버는 다익스트라 기반 탐색으로 시간·교통비·체력·환승·경유 조건을 고려한 기준 경로를 계산합니다. 기준 경로 시간에 레벨별 여유 배율을 적용해 제한 시간을 정합니다.
3. 화면의 이동 가능 역과 수단은 서버 견적과 남은 자원을 기준으로 표시합니다. 이동하면 서버가 비용을 다시 계산하고 새 상태와 결과를 반환합니다.
4. 종료 화면에서 플레이한 경로를 기준 경로와 비교합니다. 현재 힌트는 두 경로가 처음 갈라진 지점을 바탕으로 서버에서 생성합니다.

## 데이터와 기록 저장

| 위치 | 저장하는 내용 |
| --- | --- |
| 브라우저 저장소 | 설정, 레벨별 최고 별점, 이 브라우저와 탭의 플레이 횟수 |
| `data/preview.sqlite` | 로컬 미리보기의 ROUTE 진행과 INFINITY 일반·일일 기록 |
| `data/infinity.sqlite` | SQLite를 지원하는 기존 서버의 기본 저장 파일. `ROUTE_DB`로 변경 가능 |
| 서버 메모리 | 지구 체험, SQLite 미사용 시 진행 중 라운드 |
| `data/game_history.json` | 이전 버전의 결과 기록과 SQLite 미사용 시 종료 기록 |

이어하기에는 같은 브라우저의 게스트 쿠키와 원래 저장 파일이 필요합니다. 쿠키를 지우거나 다른 컴퓨터에서 실행하면 기존 진행을 찾을 수 없습니다. 실행 후 생성된 DB와 플레이 기록은 공유하지 마세요.

## 발표 및 개발 문서

- [발표자 가이드](docs/presentation-guide.md)에서 기본 개념, 시연 순서와 예상 질문을 확인합니다.
- [기술 및 데이터 구조](docs/technical-overview.md)에서 라운드 생성, 경로 알고리즘, 기록 필드와 API를 확인합니다.
- [함수 및 API 참조](docs/function-reference.md)에서 파일별 수정 위치를 찾을 수 있습니다.
