// 서버에서 뉴스와 핫한 이슈를 가져오고, 해외 제목을 번역합니다.

// 아래쪽의 "몇 개 골랐어요" 막대.
const drawSelectBar = () => {
  $('bar').hidden = !selectedNews.size;
  $('cnt').textContent = selectedNews.size + '개 골랐어요';
};

// 핫한 이슈를 가져옵니다. 만드는 중이면 다 될 때까지 기다립니다.
async function loadHot(now) {
  try {
    let r = await postJson('/api/hot', { now });
    let d = await r.json();
    if (!r.ok) throw Error(d.error);
    const put = () => {
      hotData = d;
      for (const g of d.issues) g.items = rememberNews(g.items);
      hotLoading = d.working;
      if (currentTab === 'hot') drawHotList();
      if (startOpen) drawStartCards();
      openFirstIssue();
    };
    put();
    if (d.working) {
      r = await postJson('/api/hot', { wait: true });
      d = await r.json();
      if (!r.ok) throw Error(d.error);
      put();
    }
  } catch (e) {
    hotLoading = false;
    hotData.error = e.message === 'Failed to fetch' ? '서버에 연결하지 못했어요.' : e.message;
    if (currentTab === 'hot') drawHotList();
  }
}

// 저절로 열린 화면도 주소에 남겨야 뒤로 가기로 돌아올 수 있습니다.
const autoOpen = (id) => {
  if (startOpen) return; // 첫 화면을 보는 중이면 저절로 넘어가지 않습니다.
  if (showPage(id)) history.replaceState(null, '', '#' + id);
};

// 넓은 화면이면 1위 이슈를 미리 열어 둡니다.
const openFirstIssue = () => {
  if (
    !startOpen &&
    !currentId &&
    innerWidth >= 900 &&
    hotData.issues[0] &&
    !(location.hash && showPage(location.hash.slice(1)))
  )
    autoOpen(hotData.issues[0].id);
};

let titleQueue = new Set(); // 번역을 기다리는 뉴스 id

// 해외 뉴스 제목을 24개씩 번역해 화면에 바꿔 넣습니다.
async function translateTitles(list) {
  if (!autoTranslate) return;
  for (const x of list) if (x.region === 'world' && !x.ko) titleQueue.add(x.id);
  if (titleBusy || !titleQueue.size) return;
  titleBusy = true;
  $('tmsg').textContent = '';
  try {
    while (titleQueue.size && autoTranslate) {
      const ids = [...titleQueue].slice(0, 24);
      ids.forEach((i) => titleQueue.delete(i));
      $('autot').textContent = '해외 제목을 번역하는 중';
      const r = await postJson('/api/titles', { ids });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      for (const [i, k] of Object.entries(d)) {
        const x = knownNews.get(i);
        if (x && k) {
          x.ko = k.t;
          x.kod = k.d;
          if (autoTranslate) {
            for (const e of document.querySelectorAll(`[data-ti="${i}"]`)) e.textContent = k.t;
            if (k.d) for (const e of document.querySelectorAll(`[data-de="${i}"]`)) e.textContent = k.d;
          }
        }
      }
    }
  } catch (e) {
    titleQueue.clear();
    $('tmsg').textContent =
      '제목을 번역하지 못했습니다. ' +
      (e.message === 'Failed to fetch' ? '서버가 꺼져 있습니다.' : e.message);
  } finally {
    titleBusy = false;
    $('autot').textContent = '해외 제목을 한국어로';
  }
}

// 뉴스를 가져와 화면 전체를 그립니다. 처음 열 때와 "새로 가져오기"에서 씁니다.
async function loadNews(now) {
  $('reload').disabled = true;
  if (!updatedAt) drawScreen();
  try {
    const r = await fetch('/api/news' + (now ? '?now' : ''));
    if (!r.ok) throw 0;
    const d = await r.json();
    allNews = rememberNews(d.items);
    await loadMyRoom().catch(() => {});
    newsSources = d.sources;
    markets = d.markets;
    updatedAt = d.at;
    failedSources = d.failed;
    freshIds = new Set();
    pendingNews = null;
    $('fresh').hidden = true;
    hotLoading = !hotData.issues.length;
    drawScreen();
    if (location.hash) handleRoute();
    loadHot(now).then(() => {
      if (
        window.CLOUD &&
        !startOpen &&
        !firstLoadDone &&
        currentTab === 'hot' &&
        !hotData.issues.length &&
        !location.hash
      )
        document.querySelector('[data-t=all]')?.click();
      firstLoadDone = true;
    });
    if (currentTab === 'im') loadImpact(now);
    if (currentTab === 'st') loadShorts(now);
    if (currentTab === 'kw' && trendCountry !== 'KR') loadTrends();
    loadTrends('KR');
    drawRanking();
    if (currentTab === 'rp') loadReports(now);
  } catch {
    $('when').textContent = '서버에 연결하지 못했어요. start.bat이 켜져 있는지 확인해 주세요.';
  } finally {
    $('reload').disabled = false;
  }
}
