// 여러 화면이 함께 쓰는 도구와 상태(지금 고른 메뉴, 받아 온 뉴스 등)를 모은 파일. 가장 먼저 불러옵니다.

// 1분(1000분의 1초 단위)
const MINUTE = 6e4;

// 1시간(1000분의 1초 단위)
const HOUR = 36e5;

// id로 화면 요소를 찾습니다.
const $ = (i) => document.getElementById(i);

// 글자를 HTML에 안전하게 넣을 수 있게 바꿉니다.
const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

// 메뉴 아이콘 그림(SVG 경로).
const MENU_ICONS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  ai: 'M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM8 11h.01M12 11h.01M16 11h.01',
  lv: 'M13 3L5 13.500h6L10 21l8-10.500h-6z',
  kw: 'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM14.500 14.500L20 20',
  hot: 'M12 3c1 4 5 5.5 5 10.500a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.500 1 2 1.500 2C11 8.500 10.500 6 12 3z',
  st: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM10 9v6l5-3z',
  cd: 'M8 4h9a2 2 0 0 1 2 2v11M5 8h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z',
  rp: 'M6 3h8l4 4v14H6zM9 12h6M9 16h6',
  fc: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2.200 2.200L15.500 10',
  all: 'M4 6h16M4 12h16M4 18h16',
  ka: 'M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 9h7M7 13h7',
  wa: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3.500 3 3.500 15 0 18M12 3c-3.500 3-3.500 15 0 18',
  wm: 'M9 4L3 6.500v13.500l6-2.500 6 2.500 6-2.500V4l-6 2.500zM9 4v13.500M15 6.500V20',
  kv: 'M4 6h16v12H4zM10 9.500v5l4.500-2.500z',
  wv: 'M4 6h16v12H4zM10 9.500v5l4.500-2.500z',
  mk: 'M4 19V5M4 19h16M7 15l4-5 3 3 5-7',
  im: 'M4 17l5-5 4 3 7-8M15 7h5v5',
  eco: 'M3 9l9-4 9 4-9 4zM7 11v5c3 2.500 7 2.500 10 0v-5',
  my: 'M6 4h12v16l-6-4.500L6 20z',
};

// 아이콘 HTML을 만듭니다.
const iconHtml = (d, c = '') =>
  '<svg class="ic ' + c + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';

// 메뉴 이름표(ai, hot, lv …)는 코드 곳곳에서 메뉴를 가리킬 때 씁니다.
// 메뉴 목록: [메뉴 이름표, 화면에 보일 이름, 이 메뉴에 들어갈 뉴스인지 고르는 함수]
const TABS = [
  ['ai', '나의 AI', () => false],
  ['hot', '핫한 이슈', () => false],
  ['lv', '실시간 이슈', () => false],
  ['kw', '인기 검색어', () => false],
  ['st', '오늘의 쇼츠', () => false],
  ['cd', '이슈 카드', () => false],
  ['rp', '이슈 보고서', () => false],
  ['fc', '사실 확인', () => false],
  ['all', '전체 뉴스', () => true],
  ['ka', '국내 기사', (x) => x.region === 'kr' && x.type === 'article'],
  ['wa', '세계 뉴스', (x) => x.region === 'world' && x.type === 'article'],
  ['wm', '세계 지도', () => false],
  ['kv', '국내 유튜브', (x) => x.region === 'kr' && x.type === 'video'],
  ['wv', '해외 유튜브', (x) => x.region === 'world' && x.type === 'video'],
  ['mk', '세계 증시', () => false],
  ['im', '뉴스와 주가', () => false],
  [
    'eco',
    '경제 공부',
    (x) => x.kind && (studyTab === 'base' ? x.kind === 'base' : x.kind === 'now' && x.region === studyTab),
  ],
  ['my', '나의 공부방', () => false],
];

// 이 기기에 남기는 설정을 읽거나(값 없이) 저장합니다(값과 함께).
const setting = (k, v) => {
  try {
    if (v === undefined) return localStorage[k];
    localStorage[k] = v;
  } catch {}
};

// 서버에 JSON을 보냅니다. 지도에서 찾은 뉴스면 어느 지역인지도 함께 알려 줍니다.
const postJson = (u, b, signal) => {
  const p = [...new Set([...(b.ids || []), b.id].map((i) => knownNews.get(i)?.place).filter(Boolean))];
  return fetch(u, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(p.length ? { ...b, places: p } : b),
    signal,
  });
};

let allNews = []; // 받아 온 뉴스 전체
let newsSources = []; // 매체 목록
let updatedAt = 0; // 뉴스를 마지막으로 가져온 시각
let failedSources = []; // 가져오지 못한 매체
let hotData = { issues: [] }; // 핫한 이슈
let hotLoading = false; // 핫한 이슈를 만드는 중인지
let currentTab = 'hot'; // 지금 고른 메뉴
let sourceFilter = ''; // 고른 매체(빈 글자면 전체)
let searchText = ''; // 찾기 칸에 적은 말
let shownCount = 30; // 목록에 보여 줄 개수
let selectedNews = new Map(); // 묶어서 요약하려고 고른 뉴스
let knownNews = new Map(); // 지금까지 본 모든 뉴스(id로 찾기)
let streamControl = null; // 받고 있는 AI 답을 멈추는 손잡이
let explainLevel = setting('level') || 'normal'; // 설명 난이도(normal, easy, short)
let autoTranslate = setting('auto') !== '0'; // 해외 제목을 한국어로 볼지
let titleBusy = false; // 제목을 번역하는 중인지
let runAfterOpen = ''; // 화면을 연 뒤 바로 요약할 id
let currentId = ''; // 오른쪽에 열려 있는 것의 id
let listScroll = 0; // 휴대폰에서 목록으로 돌아갈 때의 위치
let studyTab = 'base'; // 경제 공부에서 고른 갈래
let myRoomTab = 'saved'; // 나의 공부방에서 고른 갈래
let marketTab = 'idx'; // 세계 증시에서 고른 갈래
let markets = []; // 증시 종목 목록
let marketNews = {}; // 종목별 관련 뉴스
let impactData = { list: [] }; // 뉴스와 주가 자료
let impactLoading = false; // 뉴스와 주가를 만드는 중인지
let reportTab = 'all'; // 이슈 보고서에서 고른 갈래
let cardTab = 'deck'; // 이슈 카드에서 고른 갈래
let reportData = { list: [], now: [] }; // 보고서 목록
let reportCache = new Map(); // 열어 본 보고서 전체 글
let reportLoading = false; // 보고서를 쓰는 중인지
let myRoom = { saved: [], seen: [] }; // 나의 공부방(저장한 것, 최근 본 것, 대화)
let aiTexts = {}; // 이번에 받은 요약과 번역
let freshIds = new Set(); // 새로 들어온 뉴스 id
let pendingNews = null; // 받아 두고 아직 화면에 넣지 않은 새 뉴스
let lastPollAt = Date.now(); // 새 소식을 마지막으로 확인한 시각

// "5분 전"처럼 지난 시간을 글로 바꿉니다.
const timeAgo = (x) => {
  if (x.noTime) return '최근';
  const m = Math.max(0, Math.round((Date.now() - x.time) / MINUTE));
  return m < 1
    ? '방금'
    : m < 60
      ? m + '분 전'
      : m < 1440
        ? Math.floor(m / 60) + '시간 전'
        : m < 43200
          ? Math.floor(m / 1440) + '일 전'
          : new Date(x.time).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long' });
};

// 보여 줄 제목: 번역이 켜져 있고 번역이 있으면 한국어 제목을 씁니다.
const titleOf = (x) => (autoTranslate && x.ko) || x.title;

// 지금 메뉴에 들어갈 뉴스인지 고르는 함수를 돌려줍니다.
const tabFilter = () => {
  const f = TABS.find((t) => t[0] === currentTab)[2];
  return currentTab === 'eco' ? f : (x) => !x.group && f(x);
};

// 받은 뉴스를 기억합니다. 이미 아는 뉴스면 내용만 새로 바꿉니다.
const rememberNews = (list) =>
  list.map((x) => {
    const o = knownNews.get(x.id);
    if (!o) {
      knownNews.set(x.id, x);
      return x;
    }
    return Object.assign(o, x);
  });

// 시각을 "오후 3:30"처럼 바꿉니다.
const formatTime = (t) => new Date(t).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });

// 메뉴, 매체, 찾는 말에 맞는 뉴스만 고릅니다.
const filterNews = () => {
  const f = tabFilter();
  const list =
    currentTab === 'eco' && studyTab !== 'base' ? [...allNews].sort((a, b) => b.time - a.time) : allNews;
  return list.filter(
    (x) =>
      f(x) &&
      (!sourceFilter || x.source === sourceFilter) &&
      (!searchText || (x.title + ' ' + (x.ko || '')).toLowerCase().includes(searchText)),
  );
};

// 목록 오른쪽의 작은 사진.
const thumbnailHtml = (x) =>
  x.image
    ? '<div class="p"><img src="' +
      escapeHtml(x.image) +
      '" alt="" loading="lazy" referrerpolicy="no-referrer">' +
      (x.type === 'video' ? '<i></i>' : '') +
      '</div>'
    : '';

// 뉴스 한 줄. withCheckbox가 있으면 고르기 칸도 넣습니다.
const newsRowHtml = (x, ck) =>
  '<div class="r ' +
  (currentId === x.id ? 'on' : '') +
  '" data-o="' +
  x.id +
  '">' +
  (ck
    ? '<label class="pick"><input type="checkbox" ' +
      (selectedNews.has(x.id) ? 'checked' : '') +
      ' aria-label="고르기: ' +
      escapeHtml(titleOf(x)) +
      '"></label>'
    : '') +
  '<div class="x"><button data-ti="' +
  x.id +
  '">' +
  escapeHtml(titleOf(x)) +
  '</button><small>' +
  escapeHtml(x.name) +
  ' ' +
  timeAgo(x) +
  (freshIds.has(x.id) ? '<em>새 소식</em>' : '') +
  '</small></div>' +
  thumbnailHtml(x) +
  '</div>';

// 열리지 않는 사진은 화면에서 뺍니다.
const removeBrokenImages = (b) => {
  for (const i of b.querySelectorAll('.p img')) i.onerror = () => i.parentNode.remove();
};

// 이슈를 대표할 사진이 있는 뉴스를 고릅니다.
const coverNews = (g) => g.items.find((x) => x.image && x.type === 'article') || g.items.find((x) => x.image);
