# 뉴스 골라보기

국내외 뉴스와 유튜브를 한곳에 모아, 고른 것만 AI가 요약하고 번역하고 쉽게 설명해 주는 웹서비스입니다. PC와 휴대폰에서 모두 씁니다.

![핫한 이슈 화면](docs/home.png)

## 풀고 싶었던 문제

뉴스는 많은데 무엇이 중요한지 고르기 어렵고, 외국 뉴스는 언어 때문에 보기 힘듭니다. 그래서 **여러 매체가 함께 다룬 이슈를 먼저 보여 주고, 고른 뉴스만 쉽게 풀어 주는** 서비스를 만들었습니다.

## 주요 기능

| 기능 | 내용 |
|---|---|
| 나의 AI | 모아 둔 뉴스를 읽고 출처 번호와 함께 답하는 대화방입니다. 글쓰기나 계획도 돕습니다. |
| 핫한 이슈 | 최근 24시간 뉴스에서 여러 매체가 다룬 이슈를 묶어 순위로 보여 줍니다. |
| 실시간 이슈 | 최근 1, 3, 6시간 뉴스를 사건별로 바로 묶어 여러 매체가 함께 전하는 소식과 속보를 보여 줍니다. AI를 쓰지 않아 바로 바뀝니다. |
| 인기 검색어 | 구글 트렌드의 급상승 검색어를 한국, 미국, 일본, 영국별로 10위까지 보여 주고, 왜 오르는지 관련 뉴스로 알려 줍니다. |
| 실시간 급상승 상자 | 메뉴 위에서 급상승 검색어와 뉴스토픽을 20위까지 보여 줍니다. 접으면 한 줄로 1위부터 10위까지 차례로 바뀝니다. |
| 오늘의 쇼츠 | 핫한 이슈를 두 캐릭터가 대화하는 40초 세로 영상처럼 보여 줍니다. 무거운 소식은 농담 없이 전하고, 자료에 없는 숫자가 든 장면은 버립니다. 목소리가 든 영상 파일로 만들어 공유할 수 있고, 공유 영상에는 언론사 사진을 넣지 않습니다. |
| 읽어 주기 | 모든 메뉴의 목록과 연 글을 기기의 한국어 목소리로 차례로 읽어 줍니다. 멈춤, 이전, 다음, 속도 조절이 됩니다. |
| 이슈 카드 | 카드를 오른쪽으로 밀면 담고, 왼쪽으로 밀면 넘깁니다. |
| 이슈 보고서 | 오늘, 이번 주, 이번 달 보고서를 AI가 자동으로 쓰고 근거 뉴스를 번호로 연결합니다. |
| 보고서 알림 | 앱을 열지 않아도 정한 시각에 오늘의 보고서를 휴대폰이나 PC로 보냅니다. |
| 세계 지도 | 지도에서 나라나 도시를 누르면 그곳의 날씨와 최근 7일 뉴스를 보여 주고, 한 번에 요약합니다. |
| 요약과 번역 | 보통, 아주 쉽게, 짧게 가운데 골라 설명을 듣고 전체 번역도 봅니다. |
| 증시와 경제 공부 | 세계 증시, 뉴스가 주가에 주는 영향, 경제 공부 영상을 모았습니다. |
| 나의 공부방 | 본 뉴스를 메모와 함께 저장하고 AI에게 이어서 물어봅니다. |

## 화면

### PC

| 나의 AI | 실시간 이슈 (어두운 화면) |
|---|---|
| ![나의 AI](docs/ai.png) | ![실시간 이슈](docs/live.png) |

| 오늘의 쇼츠 | 세계 지도 |
|---|---|
| ![오늘의 쇼츠](docs/shorts.png) | ![세계 지도](docs/map.png) |

| 이슈 보고서 |
|---|
| ![이슈 보고서](docs/report.png) |

### 휴대폰

| 메뉴와 급상승 검색어 | 나의 AI | 이슈 카드 |
|---|---|---|
| <img src="docs/phone-menu.png" alt="휴대폰 메뉴" width="260"> | <img src="docs/phone-ai.png" alt="휴대폰 나의 AI" width="260"> | <img src="docs/card.png" alt="이슈 카드" width="260"> |

*사진 속 기사, 매체 이름, 검색어, 날씨, AI 답변, 그림은 모두 소개용으로 만든 가짜 예시입니다.*

## 구조

```mermaid
flowchart LR
  A[언론사 RSS] --> S[Node.js 서버]
  B[유튜브 채널] --> S
  S --> G[이슈 묶기와 순위]
  G --> R[일간 보고서] --> W[주간, 월간 보고서]
  S <--> AI[AI: Gemini]
  S <--> D[(저장: 파일 또는 Vercel Blob)]
  S --> P[PC와 휴대폰 화면]
  C[하루 3번 예약 실행] --> S
  N[15분마다 알림 시각 확인] --> S
  S --> W2[웹 푸시 알림] --> P
```

## 코드 안내 (처음 보는 분께)

### 한눈에 보는 흐름

1. `server.mjs`가 켜지면 `src/news/collect.mjs`가 언론사와 유튜브에서 뉴스를 모읍니다.
2. 브라우저가 `http://localhost:4321`을 열면 서버가 `public/` 안의 화면 파일을 보내 줍니다.
3. 화면에서 단추를 누르면 `/api/...` 주소로 부탁이 오고, `server.mjs`가 알맞은 기능 파일에 넘깁니다.
4. AI가 필요한 기능은 모두 `src/common/ai.mjs`를 거쳐 답을 받습니다.

### 폴더

```text
news-picker
├─ start.bat              더블클릭하면 서버를 켜고 화면을 엽니다
├─ AI 연결하기.bat        인터넷 서버에 Gemini 키를 넣습니다
├─ server.mjs             시작점. 화면의 요청을 알맞은 기능에 넘깁니다
├─ src
│  ├─ news                뉴스 모으기, 본문 뽑기, 제목 번역, 이슈 묶기
│  ├─ features            메뉴에 보이는 기능. 파일 하나가 기능 하나입니다
│  ├─ common              여러 파일이 함께 쓰는 것: AI, 저장, 로그인, 설정
│  └─ connect.mjs         기능 파일들에 필요한 도구를 이어 줍니다
├─ public                 화면
│  ├─ index.html          뼈대
│  ├─ css                 모양
│  └─ js                  동작. 파일 하나가 메뉴나 기능 하나입니다
├─ data                   내 기록. GitHub와 인터넷 서버에는 올라가지 않습니다
├─ static                 앱 아이콘과 알림을 받는 프로그램
├─ api                    인터넷 서버(Vercel)의 입구
├─ eval                   사실 확인 기능의 정확도 시험
└─ tools                  가끔 쓰는 도구
```

### 기능마다 볼 파일

| 화면의 메뉴 | 이름표 | 화면 파일 (`public/js`) | 서버 파일 (`src`) |
|---|---|---|---|
| 첫 화면 | - | `start.js` | 없음 (나의 AI와 전체 뉴스로 이어 줌) |
| 나의 AI | `ai` | `my-ai.js` | `features/my-ai.mjs` |
| 핫한 이슈 | `hot` | `list.js`, `article.js` | `news/hot-issue.mjs` |
| 실시간 이슈 | `lv` | `live-issue.js` | 없음 (화면에서 계산) |
| 인기 검색어, 급상승 상자 | `kw` | `trend-keyword.js`, `ranking-box.js` | `features/trends.mjs` |
| 오늘의 쇼츠 | `st` | `shorts.js`, `shorts-share.js` | `features/shorts.mjs`, `features/voice.mjs` |
| 이슈 카드 | `cd` | `issue-card.js` | 없음 (기기에 저장) |
| 이슈 보고서 | `rp` | `report.js` | `features/reports.mjs` |
| 보고서 알림 | - | `report-alarm.js` | `features/report-alarm.mjs` |
| 사실 확인 | `fc` | `fact-check.js` | `features/fact-check.mjs` |
| 전체 뉴스, 국내·세계 기사와 유튜브 | `all` `ka` `wa` `kv` `wv` | `list.js`, `article.js` | `news/collect.mjs`, `features/summary.mjs`, `features/translate.mjs` |
| 세계 지도 | `wm` | `world-map.js` | `features/world-map.mjs` |
| 세계 증시, 뉴스와 주가 | `mk` `im` | `market.js`, `market-news.js` | `features/market.mjs` |
| 경제 공부 | `eco` | `list.js`, `article.js` | `features/summary.mjs` |
| 나의 공부방 | `my` | `my-room.js` | `features/my-room.mjs` |
| AI에게 묻기 (작은 대화창) | - | `side-chat.js` | `features/side-chat.mjs` |
| 읽어 주기 | - | `read-aloud.js` | `features/voice.mjs` |

### 자주 고치는 곳

| 바꾸고 싶은 것 | 파일 |
|---|---|
| 언론사, 유튜브 채널, 증시 종목 | `src/news/news-sources.mjs` |
| 뉴스를 가져오는 간격, 보관 시간 | `src/common/settings.mjs` |
| 요약할 때 AI가 지킬 규칙 | `src/features/summary.mjs` |
| 메뉴 이름과 순서 | `public/js/common.js`의 `TABS` |
| 색 | `public/css/base.css` 맨 위 |

### 코드에서 자주 나오는 짧은 이름

`x` 뉴스 하나, `g` 이슈 하나, `m` 증시 종목이나 대화의 말 하나, `r` 서버의 답이나 기록 하나, `e` 오류나 누른 일(이벤트), `id` 고유 번호, `$('이름')` 화면에서 그 id를 가진 요소.

## 만들면서 푼 문제

- **AI가 붐벼 답이 늦음:** 여러 모델을 비교해 빠르고 정확한 것을 먼저 쓰고, 15초 안에 답이 시작되지 않거나 한도에 걸리면 다음 모델로 넘어가게 했습니다.
- **기록이 커지면 저장이 거절됨:** 압축된 응답의 버전 표시(ETag) 앞에 `W/`가 붙는 것이 원인이었습니다. 크기별로 시험해 찾아내고 고쳤습니다.
- **AI가 없는 날짜를 지어냄:** 자료에 있는 내용만 쓰도록 규칙을 정하고, 보고서에는 근거 번호를 붙여 원문을 확인할 수 있게 했습니다.
- **공개 주소의 보안:** 접속 암호와 서명된 쿠키로 로그인하게 하고, 개인 기록과 암호는 배포와 저장소에서 뺐습니다.

## 실행하기

Node.js 26이 필요합니다. AI 기능은 인터넷 서버를 거쳐 Gemini를 씁니다. 서버 연결 정보(`휴대폰 연결.html`)가 없으면 PC에 로그인된 [Claude Code](https://claude.com/claude-code)를 씁니다.

```bash
npm install
npm start
```

브라우저에서 `http://localhost:4321`을 엽니다. Vercel에 올릴 때는 `APP_KEY`(접속 암호), `BLOB_READ_WRITE_TOKEN`, `GEMINI_API_KEY`, `CRON_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`(알림용) 환경 변수를 넣습니다.

## 기술

Node.js(프레임워크 없음), HTML, CSS, JavaScript, Vercel Functions, Vercel Blob, Gemini API, Claude Code

## 세계 지도 자료

지도와 도시는 [Natural Earth](https://www.naturalearthdata.com/)(퍼블릭 도메인), 날씨는 [Open-Meteo](https://open-meteo.com/)(CC BY 4.0), 지역 뉴스는 Bing 뉴스와 구글 뉴스 검색 결과를 씁니다. 모두 비상업적인 개인 용도로만 씁니다.

## 만든 방법

기능을 하나씩 정하고 직접 써 보면서 불편한 점을 찾아 고쳐 달라고 요청하는 일을 반복했습니다. 코드는 AI 코딩 도구 Claude Code로 작성했습니다.

> 개인 학습용입니다. 기사와 영상의 권리는 각 언론사와 제작자에게 있습니다. AI 요약은 틀릴 수 있고 투자 조언이 아닙니다.
