// 실시간 이슈: 최근 몇 시간 뉴스를 사건별로 바로 묶습니다. AI를 기다리지 않습니다.

// 나눠 보기 단추
const LIVE_TABS = [
  ['1', '1시간'],
  ['3', '3시간'],
  ['6', '6시간'],
  ['f', '속보'],
];

// 실시간 이슈의 id인지 봅니다.
const isLiveId = (id) => /^n[\w-]{12}$/.test(id || '');

// 지금까지 만든 이슈
const liveIssues = new Map();

let liveTab = '3'; // 고른 시간(f는 속보)
let liveCache = {}; // 방금 만든 결과. 바뀐 것이 없으면 다시 씁니다.

// 사건을 구별하지 못하는 흔한 낱말
const LIVE_STOP_WORDS = new Set(
  '속보 단독 종합 영상 뉴스 오늘 내일 어제 새해 관련 위해 대한 대해 이후 때문 현장 인터뷰 포토 사진 자막뉴스 이슈 라이브 생중계 실시간 today says after with from over that this have will what more news live year years into about their than'.split(
    ' ',
  ),
);

// 속보인지 봅니다.
const isBreaking = (x) => /^\W*속보|\[[^\]]*속보[^\]]*\]|^breaking\b/i.test(x.title);

// 같은 회사의 신문과 유튜브를 한 매체로 셉니다.
const outletName = (x) => x.name.replace(/ (뉴스|독일|싱가포르|일본)$/, '');

// 제목에서 방송사 꼬리표, 해시태그, 날짜를 떼어 냅니다.
const cleanTitle = (x) =>
  titleOf(x)
    .replace(/\s(?:[\/｜|]|- \[).*$/, '')
    .replace(/[\[【][^\]】]*[\]】]|#\S+|🔴/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || titleOf(x);

// 제목에서 사건을 구별하는 낱말만 뽑습니다.
const titleWords = (x) =>
  splitWords(cleanTitle(x).replace(/\d+년|\d+월|\d+일|\([^)]*\)/g, ' ')).filter(
    (w) => !LIVE_STOP_WORDS.has(w) && !/^\d+$/.test(w),
  );

// 생중계나 다시보기처럼 이슈로 묶지 않을 뉴스인지 봅니다.
const isNotIssue = (x) =>
  x.group ||
  x.noTime ||
  (/live|생중계|중계방송|풀버전|풀영상|다시보기|라이브/i.test(x.title) && !isBreaking(x));

// 비슷한 제목끼리 묶습니다. 드문 낱말이 겹칠수록 같은 사건으로 보고, 2개 매체 이상인 것만 남깁니다.
function groupLiveIssues(hr) {
  const now = Date.now();
  const R = allNews
    .filter((x) => x.time > now - hr * HOUR && x.time < now + 6e5 && !isNotIssue(x))
    .sort((a, b) => a.time - b.time);
  const key = [
    hr,
    updatedAt,
    Math.floor(now / MINUTE),
    autoTranslate,
    R.reduce((n, x) => n + (x.ko ? 1 : 0), 0),
  ].join();
  if (liveCache[hr]?.key === key) return liveCache[hr].L;
  const K = R.map((x) => new Set(titleWords(x)));
  const df = new Map();
  for (const s of K) for (const w of s) df.set(w, (df.get(w) || 0) + 1);
  const idf = new Map([...df].map(([w, n]) => [w, Math.log(1 + R.length / n)]));
  const M = K.map((s) => {
    let n = 0;
    for (const w of s) n += idf.get(w);
    return n;
  });
  const sim = (a, b) => {
    let s = 0;
    let c = 0;
    for (const w of K[a])
      if (K[b].has(w)) {
        s += idf.get(w);
        c++;
      }
    return c > 1 ? s / Math.min(M[a], M[b]) : 0;
  };
  const G = [];
  R.forEach((x, i) => {
    let to = null;
    let hi = 0.34;
    for (const g of G) {
      let a = 0;
      let b = 0;
      for (const j of g) {
        const v = sim(i, j);
        if (v > a) {
          b = a;
          a = v;
        } else if (v > b) b = v;
      }
      const v = g.length > 1 ? (a + b) / 2 : a;
      if (v > hi) {
        hi = v;
        to = g;
      }
    }
    to ? to.push(i) : G.push([i]);
  });
  const used = new Set();
  const list = G.map((g) => {
    const by = new Map();
    for (const i of g) by.set(outletName(R[i]), Math.max(by.get(outletName(R[i])) || 0, R[i].time));
    if (by.size < 2) return null;
    // 다른 제목과 가장 많이 겹치는 한국어 기사를 대표로 씁니다. 순위는 매체 수와 새로움을 함께 봅니다.
    const top = g
      .map((i) => [
        i,
        g.reduce((n, j) => n + (j === i ? 0 : sim(i, j)), 0) *
          (R[i].region === 'kr' ? 1.3 : 1) *
          (R[i].type === 'video' ? 0.7 : 1),
      ])
      .sort((a, b) => b[1] - a[1])[0][0];
    const items = g.map((i) => R[i]).reverse();
    const ids = new Set(items.map((x) => x.id));
    let id =
      [...liveIssues.values()].find(
        (o) =>
          !used.has(o.id) &&
          o.items.filter((x) => ids.has(x.id)).length * 2 >= Math.min(o.items.length, items.length),
      )?.id || 'n' + items.at(-1).id;
    if (used.has(id)) id = 'n' + items[0].id;
    used.add(id);
    const o = {
      id,
      top: R[top],
      items,
      by: [...by.keys()],
      last: items[0].time,
      start: items.at(-1).time,
      hot: [...by.values()].filter((t) => t > now - 18e5).length,
      flash: items.some(isBreaking),
      score: [...by.values()].reduce((n, t) => n + Math.exp((t - now) / (hr * 18e5)), 0),
    };
    liveIssues.set(id, o);
    return o;
  })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);
  while (liveIssues.size > 300) liveIssues.delete(liveIssues.keys().next().value);
  liveCache[hr] = { key, L: list };
  return list;
}

// 이슈 이름.
const liveIssueName = (g) => cleanTitle(g.top);

// 실시간 이슈 목록.
function drawLiveList() {
  $('more').hidden = true;
  drawSelectBar();
  const now = updatedAt ? formatTime(updatedAt) + ' 기준, ' : '';
  if (!updatedAt) {
    $('when').textContent = '뉴스를 가져오는 중이에요';
    $('list').innerHTML = '';
    return;
  }
  if (liveTab === 'f') {
    const list = allNews
      .filter((x) => !x.group && !x.noTime && x.time > Date.now() - 12 * HOUR && isBreaking(x))
      .sort((a, b) => b.time - a.time)
      .slice(0, 40);
    $('when').textContent =
      now + '최근 12시간 동안 나온 속보 ' + list.length + '개예요. 새 소식이 오면 저절로 바뀌어요.';
    $('list').innerHTML =
      list.map((x) => newsRowHtml(x)).join('') || '<p class="hd">최근 12시간 동안 나온 속보가 없어요.</p>';
    removeBrokenImages($('list'));
    translateTitles(list);
    return;
  }
  const list = groupLiveIssues(+liveTab);
  $('when').textContent =
    now + '최근 ' + liveTab + '시간 동안 여러 매체가 함께 전한 소식이에요. 새 소식이 오면 저절로 바뀌어요.';
  $('list').innerHTML =
    list
      .map((g, i) => {
        const c = coverNews(g);
        return (
          '<div class="r ' +
          (currentId === g.id ? 'on' : '') +
          '" data-o="' +
          g.id +
          '"><span class="n">' +
          (i + 1) +
          '</span><div class="x"><button>' +
          escapeHtml(liveIssueName(g)) +
          '</button>' +
          (g.flash ? '<em class="mv up">속보</em>' : '') +
          (g.hot > 2 ? '<em class="mv n1">보도 급증</em>' : '') +
          '<small><b>' +
          g.by.length +
          '개 매체</b> ' +
          timeAgo({ time: g.last }) +
          ' 새 소식</small><small class="kn">' +
          escapeHtml(g.by.slice(0, 4).join(', ')) +
          (g.by.length > 4 ? ' 등' : '') +
          '</small></div>' +
          (c ? thumbnailHtml(c) : '') +
          '</div>'
        );
      })
      .join('') ||
    '<p class="hd">최근 ' +
      liveTab +
      '시간 안에 여러 매체가 함께 다룬 소식이 아직 없어요. 위에서 시간을 늘려 보세요.</p>';
  removeBrokenImages($('list'));
  translateTitles(list.map((g) => g.top));
}

// 넓은 화면이면 1위를 미리 열어 둡니다.
const openFirstLive = () => {
  if (!isWide() || (isLiveId(currentId) && $('lvl'))) return;
  const f = liveTab === 'f' ? null : groupLiveIssues(+liveTab)[0];
  if (f) autoOpen(f.id);
};

// 이슈 하나를 엽니다.
function openLiveIssue(id) {
  let g = liveIssues.get(id);
  if (!g) {
    g = groupLiveIssues(6).find((o) => o.items.some((x) => x.id === id.slice(1)));
    if (g && g.id !== id) liveIssues.set(id, g);
  }
  if (!g) {
    $('page').innerHTML =
      '<h1>지금은 목록에서 내려간 이슈예요</h1><p class="meta">목록에서 다른 이슈를 골라 주세요.</p>';
    return;
  }
  const c = coverNews(g);
  const hm = (t) => new Date(t).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
  $('page').innerHTML =
    '<span class="tag">실시간 이슈</span><h1>' +
    escapeHtml(liveIssueName(g)) +
    '</h1><p class="meta">' +
    hm(g.start) +
    '부터 ' +
    g.by.length +
    '개 매체가 뉴스 ' +
    g.items.length +
    '개를 냈어요. ' +
    escapeHtml(g.by.join(', ')) +
    '</p>' +
    (c && c.type === 'article'
      ? '<img class="lead" src="' + escapeHtml(c.image) + '" alt="" referrerpolicy="no-referrer">'
      : '') +
    '<div class="do">' +
    levelButtonsHtml() +
    '<button class="k" id="run">무슨 일인지 알아보기</button></div><div id="sum" class="box" aria-live="polite" hidden></div><div class="rel"><h2>새로 나온 순서</h2><div id="lvl">' +
    g.items.map((x) => newsRowHtml(x)).join('') +
    '</div></div>';
  bindLeadImage();
  translateTitles(g.items);
  bindSummaryButton(
    sortByOutlet([...g.items])
      .slice(0, 6)
      .map((x) => x.id),
  );
}
