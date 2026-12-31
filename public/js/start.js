// 첫 화면: 가운데에 큰 제목과 입력 칸이 있고, 양옆에서 뉴스 사진과 기능 카드가 천천히 움직입니다.

let startOpen = false; // 첫 화면이 열려 있는지
let startCardLevel = -1; // 카드에 넣은 자료: 기능만(0), 뉴스 사진까지(1), 핫한 이슈까지(2)

// 한 줄에 들어갈 카드 수. 세 번째마다 기능 카드를 넣습니다.
const CARDS_IN_LANE = 6;

// 사진 사이에 넣을 기능(메뉴 이름표)
const START_FEATURES = ['st', 'wm', 'fc', 'rp', 'cd', 'lv', 'mk', 'kw'];

// 카드에 쓸 뉴스를 고릅니다. 핫한 이슈가 먼저이고, 모자라면 매체마다 하나씩 최근 기사를 넣습니다.
function startNews(count) {
  const cards = [];
  const images = new Set();
  const add = (id, title, x) => {
    if (!x || images.has(x.image) || cards.length >= count) return;
    images.add(x.image);
    cards.push({ id, title, image: x.image });
  };
  for (const g of hotData.issues) add(g.id, g.title, coverNews(g));
  const outlets = new Set();
  for (const x of allNews) {
    if (x.type !== 'article' || x.region !== 'kr' || !x.image || outlets.has(x.name)) continue;
    outlets.add(x.name);
    add(x.id, x.title, x);
  }
  return cards;
}

// 카드 하나. 사진이 없거나 열리지 않으면 뒤에 있는 그림이 보입니다. copy는 이어 붙인 두 번째 묶음입니다.
const startCardHtml = (c, copy) =>
  '<button class="stk" ' +
  (c.id ? 'data-o="' + escapeHtml(c.id) + '"' : 'data-t="' + c.tab + '"') +
  (copy ? ' tabindex="-1" aria-hidden="true"' : '') +
  '><span class="sti">' +
  iconHtml(MENU_ICONS[c.tab || 'ka']) +
  (c.image ? '<img src="' + escapeHtml(c.image) + '" alt="" referrerpolicy="no-referrer">' : '') +
  '</span><span class="stt">' +
  escapeHtml(c.title) +
  '</span></button>';

// 양옆에 카드를 두 줄씩 놓습니다. 보는 중에 자꾸 바뀌지 않게, 더 좋은 자료가 왔을 때만 다시 그립니다.
function drawStartCards() {
  const level = hotData.issues.length ? 2 : allNews.length ? 1 : 0;
  if (level <= startCardLevel) return;
  startCardLevel = level;
  const news = startNews(CARDS_IN_LANE * 4);
  let used = 0;
  const feature = () => {
    const tab = START_FEATURES[used++ % START_FEATURES.length];
    return { tab, title: TABS.find((t) => t[0] === tab)[1] };
  };
  const lanes = [[], [], [], []];
  for (let i = 0; i < CARDS_IN_LANE; i++)
    for (const [n, lane] of lanes.entries()) lane.push(((i + n) % 3 !== 2 && news.shift()) || feature());
  // 같은 카드를 한 번 더 이어 붙여야 끊기지 않고 계속 돌아갑니다.
  const laneHtml = (lane) =>
    '<div class="stn">' +
    lane.map((c) => startCardHtml(c)).join('') +
    lane.map((c) => startCardHtml(c, true)).join('') +
    '</div>';
  $('stl').innerHTML = laneHtml(lanes[0]) + laneHtml(lanes[1]);
  $('str').innerHTML = laneHtml(lanes[2]) + laneHtml(lanes[3]);
  for (const image of $('start').querySelectorAll('img')) image.onerror = () => image.remove();
}

// 오른쪽 읽기 화면을 비웁니다.
const clearPage = () => {
  currentId = '';
  $('page').innerHTML =
    '<h1>왼쪽에서 뉴스를 골라 보세요</h1><p class="meta">누르면 여기에서 바로 읽고, 요약과 번역도 받을 수 있어요.</p>';
};

// 첫 화면을 엽니다. 방문 기록에 표시를 남겨, 뒤로 가기로도 돌아올 수 있습니다.
function openStart() {
  if (startOpen) return;
  startOpen = true;
  stopShorts();
  stopReading();
  streamControl?.abort();
  clearPage();
  if (!$('chat').hidden) openChat(false);
  document.body.classList.remove('reading', 'aion');
  document.body.classList.add('start');
  $('start').hidden = false;
  startCardLevel = -1;
  drawStartCards();
  drawScreen();
  if (!isWide()) scrollTo(0, 0);
}

// 첫 화면을 닫습니다. 메뉴를 누르거나 뉴스를 열면 부릅니다.
function closeStart() {
  if (!startOpen) return;
  startOpen = false;
  document.body.classList.remove('start');
  $('start').hidden = true;
}

// 입력 칸의 글을 꺼냅니다. 비어 있으면 입력 칸으로 옮겨 줍니다.
function takeStartText() {
  const text = $('stq').value.trim();
  if (text) $('stq').value = '';
  else $('stq').focus();
  return text;
}

// AI에게 묻기: 새 대화를 열고 질문을 보냅니다.
$('stform').onsubmit = (e) => {
  e.preventDefault();
  const text = takeStartText();
  if (!text) return;
  history.pushState(null, '', '#ai');
  aiDraft = '';
  setTab('ai');
  handleRoute();
  if (aiRunning.has('')) $('aiq').value = aiDraft = text;
  else sendAi({}, text);
};

// 뉴스 찾기: 전체 뉴스에서 제목을 찾습니다.
$('stfind').onclick = () => {
  const text = takeStartText();
  if (!text) return;
  setTab('all');
  $('find').value = text;
  searchText = text.toLowerCase();
  drawList();
};

$('sthot').onclick = () => setTab('hot');

$('stshort').onclick = () => setTab('st');

// 카드를 누르면 그 뉴스나 기능을 엽니다.
$('start').addEventListener('click', (e) => {
  const card = e.target.closest('.stk')?.dataset;
  if (!card) return;
  if (card.t) return setTab(card.t);
  currentTab = 'hot';
  goTo(card.o);
});
