// 메뉴 위의 실시간 급상승 상자. 1~10위는 지금의 급상승 검색어, 11~20위는 지난 24시간 안에 올랐던
// 검색어입니다.

let rankingTab = 'kw'; // 급상승 검색어(kw)인지 뉴스토픽(nt)인지
let rankingPage = 0; // 0이면 1~10위, 1이면 11~20위
let rankingClosed = setting('rkShut') === '1'; // 상자를 접었는지
let rankingIndex = 0; // 접었을 때 보여 줄 순서

// 상자 요소
const rankingBox = document.createElement('section');

rankingBox.id = 'rk';

rankingBox.setAttribute('aria-label', '실시간 급상승');

// 상자에 넣을 순위.
const rankingItems = () =>
  rankingTab === 'kw'
    ? [...(trendData.KR?.list || []), ...(trendData.KR?.old || [])].map((k) => ({
        id: k.id,
        t: k.q,
        n: k.hits ? k.hits.toLocaleString('ko-KR') + '+' : '',
      }))
    : updatedAt
      ? groupLiveIssues(3).map((g) => ({ id: g.id, t: liveIssueName(g), n: g.by.length + '곳' }))
      : [];

// 순위 한 줄.
const rankingRowHtml = (x, i) =>
  '<span class="rkn">' +
  (i + 1) +
  '</span><span class="rkw">' +
  escapeHtml(x.t) +
  '</span><span class="rkc" title="' +
  (rankingTab === 'kw' ? '구글에서 찾은 횟수(어림)' : '보도한 매체 수') +
  '"><i aria-hidden="true">↑</i>' +
  x.n +
  '</span>';

// 상자를 그립니다.
function drawRanking(turn) {
  const list = rankingItems();
  const D = trendData.KR || {};
  rankingBox.classList.toggle('shut', rankingClosed);
  const x =
    '<button class="rkx" data-rx aria-expanded="' +
    !rankingClosed +
    '" aria-label="실시간 급상승 ' +
    (rankingClosed ? '펼치기' : '접기') +
    '">' +
    iconHtml(rankingClosed ? 'M5 9l7 7 7-7' : 'M5 15l7-7 7 7') +
    '</button>';
  if (rankingClosed) {
    const T10 = list.slice(0, 10);
    rankingIndex %= T10.length || 1;
    const k = T10[rankingIndex];
    rankingBox.innerHTML =
      '<div class="rkh">' +
      (k
        ? '<button class="rkl ' +
          (turn ? 'go1' : '') +
          '" data-ro="' +
          k.id +
          '" title="' +
          escapeHtml(k.t) +
          '">' +
          rankingRowHtml(k, rankingIndex) +
          '</button>'
        : '<span class="rke">실시간 급상승</span>') +
      x +
      '</div>';
    return;
  }
  const P = list.slice(rankingPage * 10, rankingPage * 10 + 10);
  const d = new Date(rankingTab === 'kw' ? D.at || Date.now() : updatedAt || Date.now());
  const z = (n) => String(n).padStart(2, '0');
  rankingBox.innerHTML =
    '<div class="rkh"><button data-rt="kw" aria-pressed="' +
    (rankingTab === 'kw') +
    '">실시간 급상승</button><button data-rt="nt" aria-pressed="' +
    (rankingTab === 'nt') +
    '">뉴스토픽</button>' +
    x +
    '</div><div class="rkp"><button data-rp="0" aria-pressed="' +
    !rankingPage +
    '">1~10위</button><button data-rp="1" aria-pressed="' +
    !!rankingPage +
    '">11~20위</button></div>' +
    (P.length
      ? '<ol>' +
        P.map(
          (k, i) =>
            '<li><button data-ro="' +
            k.id +
            '" aria-current="' +
            (currentId === k.id) +
            '" title="' +
            escapeHtml(k.t) +
            '">' +
            rankingRowHtml(k, rankingPage * 10 + i) +
            '</button></li>',
        ).join('') +
        '</ol>'
      : '<p class="rke">' +
        (rankingTab === 'kw' && D.error
          ? escapeHtml(D.error)
          : rankingPage && list.length
            ? '검색어를 모으는 중이에요. 시간이 지나면 채워져요.'
            : '가져오고 있어요.') +
        '</p>') +
    '<div class="rkf"><span>' +
    d.getFullYear() +
    '.' +
    z(d.getMonth() + 1) +
    '.' +
    z(d.getDate()) +
    '. (' +
    '일월화수목금토'[d.getDay()] +
    ') ' +
    z(d.getHours() % 12 || 12) +
    ':' +
    z(d.getMinutes()) +
    (d.getHours() < 12 ? ' AM' : ' PM') +
    '</span><span>' +
    (rankingTab === 'kw' ? '구글 트렌드' : '보도 매체 수') +
    '</span></div>';
}

// 넓은 화면은 메뉴 위에, 휴대폰은 메뉴를 열었을 때 맨 위에 둡니다.
function placeRanking() {
  const v = $('nav');
  if (isWide()) {
    if (v.previousElementSibling !== rankingBox) v.before(rankingBox);
  } else if (rankingBox.parentNode !== v) v.querySelector('[data-x]').after(rankingBox);
}

rankingBox.onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  e.stopPropagation();
  const s = b.dataset;
  if ('rx' in s) {
    rankingClosed = !rankingClosed;
    setting('rkShut', rankingClosed ? '1' : '0');
    drawRanking();
    rankingBox.querySelector('.rkx').focus();
  } else if (s.rt) {
    rankingTab = s.rt;
    rankingPage = 0;
    drawRanking();
    rankingBox.querySelector('[data-rt=' + rankingTab + ']').focus();
  } else if (s.rp) {
    rankingPage = +s.rp;
    drawRanking();
    rankingBox.querySelector('[data-rp="' + rankingPage + '"]').focus();
  } else if (s.ro) {
    toggleMenu(false);
    goTo(s.ro);
  }
};

setInterval(() => {
  if (
    rankingClosed &&
    !document.hidden &&
    !rankingBox.matches(':hover,:focus-within') &&
    rankingBox.offsetParent
  ) {
    rankingIndex++;
    drawRanking(true);
  }
}, 3500);

addEventListener('resize', placeRanking);

drawRanking();
