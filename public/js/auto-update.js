// 자동 업데이트: 화면이 보일 때만 묻고, 목록을 내려 보는 중이면 단추로 알립니다.

// 지금 메뉴에 새로 들어올 뉴스 수.
const countPending = () => {
  const f = tabFilter();
  return pendingNews ? pendingNews.items.filter((x) => f(x) && pendingNews.fresh.has(x.id)).length : 0;
};

// 받아 둔 새 뉴스를 화면에 넣습니다.
function applyPending() {
  if (!pendingNews) return;
  freshIds = pendingNews.fresh;
  allNews = rememberNews(pendingNews.items);
  newsSources = pendingNews.sources;
  updatedAt = pendingNews.at;
  failedSources = pendingNews.failed;
  pendingNews = null;
  $('fresh').hidden = true;
  drawList();
}

// 목록 맨 위면 바로 바꾸고, 읽는 중이면 "새 소식 보기" 단추를 띄웁니다.
function offerPending() {
  const n = countPending();
  const top = (innerWidth < 900 ? scrollY : $('left').scrollTop) < 60;
  if (!pendingNews) return;
  if (innerWidth < 900 && document.body.classList.contains('reading')) return;
  if (top || !n) {
    applyPending();
    return;
  }
  $('fresh').textContent = '새 소식 ' + n + '개 보기';
  $('fresh').hidden = false;
}

// 새 소식이 있는지 서버에 묻습니다.
async function checkForUpdates() {
  if (document.hidden || $('reload').disabled || !updatedAt) return;
  lastPollAt = Date.now();
  try {
    const r = await fetch('/api/news');
    if (!r.ok) throw 0;
    const d = await r.json();
    if ($('tmsg').dataset.off) {
      $('tmsg').textContent = '';
      delete $('tmsg').dataset.off;
    }
    if (d.at !== updatedAt) {
      const old = new Set(allNews.map((x) => x.id));
      d.fresh = new Set(d.items.filter((x) => !old.has(x.id)).map((x) => x.id));
      pendingNews = d;
      if (
        (currentTab === 'lv' && !document.body.classList.contains('reading')) ||
        (currentTab === 'lv' && isWide())
      )
        applyPending();
      else offerPending();
    } else if (currentTab === 'lv') drawLiveList();
    else if (currentTab !== 'my') refreshTimes();
    loadHot();
    if (currentTab === 'im') loadImpact();
    if (currentTab === 'kw' && trendCountry !== 'KR') loadTrends();
    loadTrends('KR');
    drawRanking();
  } catch {
    $('tmsg').textContent = '자동 업데이트가 멈췄어요. start.bat이 켜져 있는지 확인해 주세요.';
    $('tmsg').dataset.off = 1;
  }
}

// 목록의 "몇 분 전"만 새로 씁니다.
const refreshTimes = () => {
  for (const e of $('list').querySelectorAll('.r')) {
    const x = knownNews.get(e.dataset.o);
    const s = e.querySelector('small');
    if (x) s.firstChild.textContent = x.name + ' ' + timeAgo(x);
  }
};

setInterval(checkForUpdates, MINUTE);

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - lastPollAt > 3e4) checkForUpdates();
});

$('fresh').onclick = () => {
  applyPending();
  $('left').scrollTop = 0;
  if (innerWidth < 900) scrollTo(0, 0);
};
