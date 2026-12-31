// 세계 증시: 시세 창은 트레이딩뷰가 공식 제공하는 위젯입니다.

// 시세 창 HTML.
const chartHtml = (w, c, ht) =>
  '<iframe class="tv" data-w="' +
  w +
  '" data-c="' +
  escapeHtml(JSON.stringify(c)) +
  '" style="height:' +
  ht +
  'px" title="시세" src="' +
  escapeHtml(chartUrl(w, c)) +
  '"></iframe><p class="tvn">시세 제공: <a href="https://kr.tradingview.com/" target="_blank" rel="noopener">TradingView</a>. 늦게 표시될 수 있고, <b>초록이 오름, 빨강이 내림</b>이에요. 한국과 색이 반대예요.</p>';

// 시세 창 주소.
const chartUrl = (w, c) =>
  'https://www.tradingview-widget.com/embed-widget/' +
  w +
  '/?locale=kr#' +
  encodeURIComponent(
    JSON.stringify({
      ...c,
      width: '100%',
      height: '100%',
      locale: 'kr',
      colorTheme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
      isTransparent: true,
    }),
  );

// 증시 갈래 이름
const MARKET_NAMES = { idx: '세계 지수', kr: '한국', st: '해외 종목', fx: '환율과 원자재' };

// 종목 목록.
function drawMarketList() {
  $('more').hidden = true;
  drawSelectBar();
  $('when').textContent =
    marketTab === 'kr'
      ? '누르면 시세와 관련 뉴스를 볼 수 있어요.'
      : '누르면 차트와 영향을 주는 뉴스를 볼 수 있어요.';
  const o = (id, n, d, t) =>
    '<div class="r ' +
    (currentId === id ? 'on' : '') +
    '" data-o="' +
    id +
    '"><div class="x"><button>' +
    escapeHtml(n) +
    '</button><small>' +
    escapeHtml(d) +
    '</small></div>' +
    (t ? '<span class="go">' + t + '</span>' : '') +
    '</div>';
  $('list').innerHTML =
    o('mo-' + marketTab, '한눈에 보기', MARKET_NAMES[marketTab] + ' 시세 모아 보기') +
    markets
      .filter((m) => m.group === marketTab)
      .map((m) => o(m.id, m.name, m.about, m.tv ? '' : '뉴스 해설'))
      .join('');
}

// 한 갈래의 시세를 모아 보여 줍니다.
function openMarketOverview(g) {
  const list = markets.filter((m) => m.group === g && m.tv);
  $('page').innerHTML =
    '<h1>' +
    MARKET_NAMES[g] +
    '</h1>' +
    (g === 'kr'
      ? '<p class="meta">뉴욕에서 거래되는 한국 시장 ETF와 한국 기업의 달러 시세예요. 코스피와 삼성전자처럼 한국거래소 종목은 이 화면에 시세를 띄울 수 없어, 왼쪽에서 고르면 뉴스 해설과 시세 링크를 보여 드려요.</p>'
      : '') +
    chartHtml(
      'market-quotes',
      {
        symbolsGroups: [
          { name: MARKET_NAMES[g], symbols: list.map((m) => ({ name: m.tv, displayName: m.name })) },
        ],
        showSymbolLogo: true,
      },
      100 + list.length * 37,
    );
}

// 종목 하나의 차트와 관련 뉴스를 엽니다.
function openMarket(m) {
  $('page').innerHTML =
    '<span class="tag">' +
    MARKET_NAMES[m.group] +
    '</span><h1>' +
    escapeHtml(m.name) +
    '</h1><p class="meta">' +
    escapeHtml(m.about) +
    '</p>' +
    (m.tv
      ? chartHtml(
          'symbol-overview',
          {
            symbols: [[m.name, m.tv + '|1M']],
            chartOnly: false,
            scalePosition: 'right',
            scaleMode: 'Normal',
            fontSize: '12',
            noTimeScale: false,
            valuesTracking: '1',
            changeMode: 'price-and-percent',
            chartType: 'area',
            dateRanges: ['1d|5', '1m|60', '3m|60', '12m|1D', '60m|1W'],
          },
          420,
        )
      : '<p class="meta">한국거래소 시세는 이 화면에 띄울 수 없어서 링크로 열어 드려요.</p><p style="margin-top:14px"><a class="lk" href="' +
        escapeHtml(m.link) +
        '" target="_blank" rel="noopener">네이버 증권에서 시세 보기</a></p>') +
    '<div class="do">' +
    levelButtonsHtml() +
    '<button class="k" id="run">뉴스가 어떻게 영향을 주는지 보기</button></div><div id="sum" class="box" aria-live="polite" hidden></div><div class="rel" id="rel"></div>';
  bindLevelButtons();
  $('run').onclick = () =>
    streamAnswer(
      $('run'),
      $('sum'),
      '/api/why',
      { id: m.id, level: explainLevel },
      '관련 뉴스를 읽고 정리하고 있어요. 보통 10~40초 걸려요.',
    );
  fetch('/api/market?id=' + m.id)
    .then((r) => r.json())
    .then((list) => {
      if (currentId !== m.id) return;
      list = marketNews[m.id] = rememberNews(list);
      $('rel').innerHTML =
        '<h2>관련 뉴스 ' +
        list.length +
        '개</h2>' +
        (list.map((x) => newsRowHtml(x)).join('') || '<p class="meta">최근 3일 안에 관련 뉴스가 없어요.</p>');
      removeBrokenImages($('rel'));
      translateTitles(list);
      if (!$('chat').hidden) drawContext();
    })
    .catch(() => {});
}
