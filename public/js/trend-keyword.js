// 인기 검색어: 구글 트렌드의 급상승 검색어를 순위로 보여 주고, 누르면 왜 오르는지 뉴스로 알려 줍니다.

// 나라 단추
const TREND_COUNTRIES = [
  ['KR', '한국'],
  ['US', '미국'],
  ['JP', '일본'],
  ['GB', '영국'],
];

// 검색어의 id인지 봅니다.
const isTrendId = (id) => /^q(KR|US|JP|GB)[0-9a-f]{12}$/.test(id || '');

// 나라별 인기 검색어
const trendData = {};

// 받아 둔 검색어 관련 뉴스
const trendNewsCache = new Map();

let trendCountry = 'KR'; // 고른 나라

// id로 검색어를 찾습니다.
const findTrend = (id) =>
  isTrendId(id)
    ? trendData[id.slice(1, 3)]?.list?.concat(trendData[id.slice(1, 3)].old || []).find((x) => x.id === id)
    : null;

// 나라 이름.
const countryName = (g) => TREND_COUNTRIES.find((k) => k[0] === g)[1];

// 검색 횟수를 "2만"처럼 씁니다.
const formatHits = (n) => (n >= 1e4 ? (n / 1e4).toLocaleString('ko-KR') + '만' : n.toLocaleString('ko-KR'));

// 순위가 오르내린 표시.
const rankMoveHtml = (m) =>
  m === 'new'
    ? '<em class="mv n1">새로 올라옴</em>'
    : m > 0
      ? '<em class="mv up">▲ ' + m + '</em>'
      : m < 0
        ? '<em class="mv dn">▼ ' + -m + '</em>'
        : '';

// 인기 검색어 목록.
function drawTrendList() {
  $('more').hidden = true;
  drawSelectBar();
  const D = trendData[trendCountry] || {};
  const list = D.list || [];
  $('when').textContent = list.length
    ? formatTime(D.at) + ' 기준, 구글에서 갑자기 많이 찾는 말이에요. 자동으로 바뀌어요.'
    : D.error
      ? ''
      : '인기 검색어를 가져오고 있어요.';
  $('list').innerHTML =
    list
      .map((k, i) => {
        const n = k.news[0];
        const p = k.news.find((x) => x.image);
        return (
          '<div class="r ' +
          (currentId === k.id ? 'on' : '') +
          '" data-o="' +
          k.id +
          '"><span class="n">' +
          (i + 1) +
          '</span><div class="x"><button>' +
          escapeHtml(k.q) +
          '</button>' +
          rankMoveHtml(k.move) +
          '<small><b>' +
          (k.hits ? formatHits(k.hits) + '회 이상 검색' : '검색 급상승') +
          '</b> ' +
          timeAgo(k) +
          '부터</small>' +
          (n ? '<small class="kn" data-ti="' + n.id + '">' + escapeHtml(titleOf(n)) + '</small>' : '') +
          '</div>' +
          (p ? thumbnailHtml(p) : '') +
          '</div>'
        );
      })
      .join('') ||
    (D.error ? '<p class="hd err">' + escapeHtml(D.error) + ' 새로 가져오기를 눌러 주세요.</p>' : '');
  removeBrokenImages($('list'));
  translateTitles(list.map((k) => k.news[0]).filter(Boolean));
}

// 인기 검색어를 가져옵니다.
async function loadTrends(g = trendCountry) {
  try {
    const d = await getJson('/api/trends?geo=' + g);
    for (const k of [...d.list, ...d.old]) k.news = rememberNews(k.news);
    trendData[g] = d;
  } catch (e) {
    if (!trendData[g]?.list) trendData[g] = { error: errorText(e) };
  }
  if (g === 'KR') drawRanking();
  if (currentTab !== 'kw' || trendCountry !== g) return;
  drawTrendList();
  const f = trendData[g].list?.[0];
  if (f && isWide() && (!isTrendId(currentId) || currentId.slice(1, 3) !== g) && !knownNews.has(currentId))
    autoOpen(f.id);
}

// 검색어 하나를 엽니다.
async function openTrend(id) {
  const g = id.slice(1, 3);
  let k = findTrend(id);
  if (!k) {
    $('page').innerHTML = '<p class="meta">인기 검색어를 불러오고 있어요.</p>';
    await loadTrends(g);
    if (currentId !== id) return;
    k = findTrend(id);
    if (!k) {
      $('page').innerHTML =
        '<h1>지금은 순위에서 내려간 검색어예요</h1><p class="meta">목록에서 다른 검색어를 골라 주세요.</p>';
      return;
    }
  }
  const n = trendData[g].list.concat(trendData[g].old || []).indexOf(k) + 1;
  const e = encodeURIComponent(k.q);
  $('page').innerHTML =
    '<span class="tag">' +
    countryName(g) +
    ' 인기 검색어 ' +
    n +
    '위</span><h1>' +
    escapeHtml(k.q) +
    '</h1><p class="meta">' +
    (k.hits ? '구글에서 ' + formatHits(k.hits) + '회 이상 찾았고, ' : '') +
    timeAgo(k) +
    '부터 많이 찾기 시작했어요.</p><div class="do">' +
    levelButtonsHtml() +
    '<button class="k" id="run" hidden>왜 인기인지 알아보기</button><div class="t2 kl"><a href="https://search.naver.com/search.naver?query=' +
    e +
    '" target="_blank" rel="noopener">네이버에서 찾기</a><a href="https://www.google.com/search?q=' +
    e +
    '" target="_blank" rel="noopener">구글에서 찾기</a></div></div><div id="sum" class="box" aria-live="polite" hidden></div><div class="rel"><h2>관련 뉴스</h2><div id="kwl"><p class="meta">뉴스를 찾고 있어요.</p></div></div><p class="tvn">순위 자료: 구글 트렌드. 검색 횟수는 구글이 어림한 값이에요.</p>';
  bindLevelButtons();
  let list = getFresh(trendNewsCache, id, 10 * MINUTE);
  try {
    if (!list) {
      list = rememberNews(await getJson('/api/place?id=' + encodeURIComponent(k.key)));
      trendNewsCache.set(id, { at: Date.now(), d: list });
    }
  } catch (x) {
    list = k.news;
    if (!list.length && currentId === id && $('kwl')) {
      $('kwl').innerHTML = '<p class="err">' + escapeHtml(errorText(x)) + '</p>';
      return;
    }
  }
  if (currentId !== id || !$('kwl')) return;
  $('kwl').innerHTML =
    list.map((x) => newsRowHtml(x)).join('') ||
    '<p class="meta">관련 뉴스를 찾지 못했어요. 위의 네이버나 구글에서 찾아보세요.</p>';
  removeBrokenImages($('kwl'));
  translateTitles(list);
  $('run').hidden = !list.length;
  $('run').onclick = () =>
    streamAnswer(
      $('run'),
      $('sum'),
      '/api/summary',
      { ids: list.slice(0, 6).map((x) => x.id), level: explainLevel },
      '뉴스를 읽고 정리하고 있어요. 보통 10~40초 걸려요.',
    );
  if (!$('chat').hidden) drawContext();
}
