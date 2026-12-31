// 메뉴와 단추를 연결하고 첫 화면을 여는 파일. 다른 파일을 모두 불러온 뒤 마지막에 실행합니다.

// 휴대폰에서 메뉴를 열거나 닫습니다.
const toggleMenu = (on) => {
  document.body.classList.toggle('menu', on);
  $('mn').setAttribute('aria-expanded', on);
};

// PC에서 메뉴를 접거나 폅니다.
const foldMenu = (on) => {
  document.body.classList.toggle('fold', on);
  setting('fold', on ? '1' : '0');
  $('mn').setAttribute('aria-expanded', !on);
};

if (setting('fold') === '1' && isWide()) foldMenu(true);

$('mn').onclick = () => {
  if (isWide()) {
    foldMenu(false);
    $('nav').querySelector('[data-x]').focus({ preventScroll: true });
  } else toggleMenu(true);
};

$('scrim').onclick = () => toggleMenu(false);

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') toggleMenu(false);
});

// 메뉴를 바꿉니다.
const setTab = (t) => {
  if (startOpen) {
    closeStart();
    // 방문 기록에 첫 화면을 남겨 두어 뒤로 가기로 돌아올 수 있게 합니다.
    if (!location.hash) history.pushState(null, '', location.pathname + location.search);
  }
  if (reader?.mode === 'list') stopReading();
  currentTab = t;
  sourceFilter = '';
  searchText = '';
  $('find').value = '';
  shownCount = 30;
  if (pendingNews) applyPending();
  drawScreen();
  $('left').scrollTop = 0;
  if (t === 'hot') openFirstIssue();
  if (t === 'mk' && innerWidth >= 900) autoOpen('mo-' + marketTab);
  if (t === 'wm' && isWide()) autoOpen('wm');
  if (t === 'ai') {
    loadAiRooms();
    if (isWide() && !isAiId(currentId)) autoOpen('ai');
  }
  toggleMenu(false);
  if (t === 'st') {
    shortsTab = 'today';
    openShortsFirst = true;
    drawScreen();
    loadShorts();
  } else player?.pause(true);
  if (t === 'im') loadImpact();
  if (t === 'rp') loadReports();
  if (t === 'fc') loadChecks();
  if (t === 'kw') loadTrends();
  if (t === 'lv') openFirstLive();
  if (innerWidth < 900) scrollTo(0, 0);
};

$('nav').onclick = (e) => {
  if (e.target.closest('[data-x]')) {
    if (isWide()) {
      foldMenu(true);
      $('mn').focus();
    } else toggleMenu(false);
    return;
  }
  if (e.target.closest('[data-h]')) {
    goStart();
    return;
  }
  const t = e.target.closest('[data-t]')?.dataset.t;
  if (t) setTab(t);
};

// 메뉴의 "첫 화면"이나 왼쪽 위 이름을 누르면 첫 화면으로 갑니다.
const goStart = () => {
  toggleMenu(false);
  if (startOpen) return;
  history.pushState({ start: 1 }, '', location.pathname + location.search);
  openStart();
};

$('home').onclick = goStart;

$('srcs').onchange = (e) => {
  sourceFilter = e.target.value;
  shownCount = 30;
  drawList();
};

let findTimer; // 찾기 칸에 글을 다 쓸 때까지 잠깐 기다리는 시계

$('find').oninput = () => {
  clearTimeout(findTimer);
  findTimer = setTimeout(() => {
    searchText = $('find').value.trim().toLowerCase();
    shownCount = 30;
    drawList();
  }, 250);
};

$('more').onclick = () => {
  shownCount += 30;
  drawList();
};

$('reload').onclick = () => loadNews(1);

$('auto').checked = autoTranslate;

$('auto').onchange = (e) => {
  autoTranslate = e.target.checked;
  setting('auto', autoTranslate ? '1' : '0');
  if (!autoTranslate) titleQueue.clear();
  drawList();
};

$('sub').onclick = (e) => {
  const c = e.target.dataset.c;
  if (!c) return;
  if (reader?.mode === 'list') stopReading();
  if (currentTab === 'st') {
    shortsTab = c;
    drawScreen();
    const f = currentShorts()[0];
    if (f && isWide()) autoOpen(f.id);
    return;
  }
  if (currentTab === 'lv') {
    liveTab = c;
    drawScreen();
    return;
  }
  if (currentTab === 'kw') {
    trendCountry = c;
    drawScreen();
    loadTrends();
    return;
  }
  if (currentTab === 'wm') {
    mapRegion = c;
    searchText = '';
    $('find').value = '';
    drawScreen();
    if (mapElement) mapElement.fit(REGION_BOXES[c]);
    return;
  }
  if (currentTab === 'my') myRoomTab = c;
  else if (currentTab === 'rp') reportTab = c;
  else if (currentTab === 'cd') cardTab = c;
  else if (currentTab === 'mk') marketTab = c;
  else studyTab = c;
  sourceFilter = '';
  shownCount = 30;
  drawScreen();
  if (currentTab === 'mk' && innerWidth >= 900) autoOpen('mo-' + marketTab);
};

$('list').onclick = (e) => {
  if (currentTab === 'ai' && handleAiListClick(e)) return;
  const dl = e.target.closest('[data-del]');
  if (dl) {
    likedCards = likedCards.filter((c) => c.id !== dl.dataset.del);
    setting('liked', JSON.stringify(likedCards));
    drawScreen();
    return;
  }
  const ck = e.target.closest('[data-k]');
  if (ck) {
    const c = likedCards.find((c) => c.id === ck.dataset.k);
    if (c) openCard(c);
    return;
  }
  if (currentTab === 'cd') return;
  if (e.target.closest('#pnb0')) {
    openAlarm();
    return;
  }
  if (e.target.id === 'clrSeen') {
    updateMyRoom({ op: 'clearSeen' }).catch(() => {});
    return;
  }
  const b = e.target.closest('.r');
  if (!b) return;
  const x = knownNews.get(b.dataset.o);
  if (e.target.closest('.pick')) {
    if (e.target.type !== 'checkbox') return;
    if (e.target.checked) {
      if (selectedNews.size >= 6) {
        e.target.checked = false;
        $('cnt').textContent = '6개까지 고를 수 있어요';
        return;
      }
      selectedNews.set(x.id, x);
    } else selectedNews.delete(x.id);
    drawSelectBar();
  } else goTo(b.dataset.o);
};

$('page').onclick = (e) => {
  if (isAiId(currentId) && handleAiPageClick(e)) return;
  const v = e.target.closest('[data-fv]');
  if (v) {
    voteCheck(v);
    return;
  }
  const b = e.target.closest('.r,.rf');
  if (b) goTo(b.dataset.o);
};

$('back').onclick = () => (history.length > 1 && currentId ? history.back() : (location.hash = ''));

$('clr').onclick = () => {
  selectedNews.clear();
  drawList();
};

$('many').onclick = () => goTo(selectedNews.size === 1 ? [...selectedNews.keys()][0] : 'many', 1);

$('lf').onsubmit = async (e) => {
  e.preventDefault();
  const v = $('link').value.trim();
  if (!v) return;
  $('lmsg').textContent = '';
  try {
    const r = await postJson('/api/link', { url: v });
    const d = await r.json();
    if (!r.ok) throw Error(d.error);
    $('link').value = '';
    rememberNews([d]);
    goTo(d.id);
  } catch (x) {
    $('lmsg').textContent = x.message === 'Failed to fetch' ? '서버에 연결하지 못했어요.' : x.message;
  }
};

clearPage();

addEventListener('hashchange', handleRoute);

// 뒤로 가기로 첫 화면에 들어오거나 나갈 때. 주소가 같으면 hashchange가 일어나지 않아 따로 살핍니다.
addEventListener('popstate', () => {
  if (location.hash) return;
  if (history.state?.start) openStart();
  else if (startOpen) {
    closeStart();
    setTab(currentTab);
  }
});

if (isAiId(location.hash.slice(1))) currentTab = 'ai';

if (!location.hash) {
  history.replaceState({ start: 1 }, '');
  openStart();
}

loadNews();
