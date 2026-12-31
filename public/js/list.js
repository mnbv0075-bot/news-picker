// 왼쪽 메뉴와 목록을 그리는 파일.

// 메뉴마다 목록 위에 놓을 나눠 보기 단추. tabs는 [이름표, 보일 이름], now는 지금 고른 것입니다.
function subTabs() {
  switch (currentTab) {
    case 'lv':
      return { now: liveTab, tabs: LIVE_TABS };
    case 'kw':
      return { now: trendCountry, tabs: TREND_COUNTRIES };
    case 'wm':
      return { now: mapRegion, tabs: MAP_REGIONS };
    case 'st':
      return {
        now: shortsTab,
        tabs: [
          ['today', '오늘의 쇼츠'],
          ['saved', '저장한 쇼츠 ' + savedShorts.length],
        ],
      };
    case 'cd':
      return {
        now: cardTab,
        tabs: [
          ['deck', '카드 넘기기'],
          ['like', '담은 카드 ' + likedCards.length],
        ],
      };
    case 'rp':
      return {
        now: reportTab,
        tabs: [
          ['all', '전체'],
          ['day', '일간'],
          ['week', '주간'],
          ['month', '월간'],
        ],
      };
    case 'mk':
      return {
        now: marketTab,
        tabs: [
          ['idx', '세계 지수'],
          ['kr', '한국'],
          ['st', '해외 종목'],
          ['fx', '환율·원자재'],
        ],
      };
    case 'eco':
      return {
        now: studyTab,
        tabs: [
          ['base', '기초 강의'],
          ['kr', '한국 채널'],
          ['world', '세계 채널'],
        ],
      };
    case 'my':
      return {
        now: myRoomTab,
        tabs: [
          ['saved', '저장한 것'],
          ['seen', '최근 본 것'],
        ],
      };
    default:
      return null; // 나눠 볼 것이 없는 메뉴
  }
}

// 메뉴, 제목, 나눠 보기 단추, 목록을 모두 다시 그립니다.
function drawScreen() {
  document.body.dataset.tab = currentTab;
  $('nav').innerHTML =
    '<button class="nx" data-x title="목록 닫기">' +
    iconHtml('M15 5l-7 7 7 7') +
    '목록 닫기</button>' +
    '<button class="nh" data-h title="첫 화면" aria-current="' +
    startOpen +
    '">' +
    iconHtml(MENU_ICONS.home) +
    '첫 화면</button>' +
    TABS.map(
      ([k, n]) =>
        '<button data-t="' +
        k +
        '" title="' +
        n +
        '" aria-current="' +
        (k === currentTab && !startOpen) +
        '">' +
        iconHtml(MENU_ICONS[k]) +
        n +
        (k === 'my' && myRoom.saved.length ? '<b>' + myRoom.saved.length + '</b>' : '') +
        '</button>',
    ).join('');
  placeRanking();
  const isHot = currentTab === 'hot';
  // 메뉴를 바꿨으면 고른 메뉴가 보이게 옮깁니다.
  const nav = $('nav');
  const button = nav.querySelector('[data-t][aria-current=true]');
  if (startOpen) {
    nav.dataset.at = '';
    nav.scrollTop = 0;
  } else if (nav.dataset.at !== currentTab && button) {
    nav.dataset.at = currentTab;
    nav.scrollTop = button.offsetTop - nav.offsetTop - nav.clientHeight / 2;
  }
  $('ttl').textContent = isHot ? '지금 핫한 이슈' : TABS.find((t) => t[0] === currentTab)[1];
  const isMyRoom = currentTab === 'my';
  // 뉴스 목록이 아니라 따로 만든 화면을 쓰는 메뉴
  const isSpecial = ['mk', 'im', 'rp', 'cd', 'fc', 'st', 'kw', 'lv', 'ai'].includes(currentTab);
  $('ctl').hidden = isHot || isMyRoom || isSpecial;
  const isMap = currentTab === 'wm';
  $('srcs').hidden = isMap;
  $('find').parentNode.style.gridTemplateColumns = isMap ? '1fr' : '';
  $('find').placeholder = isMap ? '나라나 도시 이름으로 찾기' : '제목에서 찾기';
  $('find').setAttribute('aria-label', $('find').placeholder);
  $('tolab').hidden =
    isHot ||
    (isSpecial && !((currentTab === 'kw' && trendCountry !== 'KR') || currentTab === 'lv')) ||
    currentTab === 'ka' ||
    currentTab === 'kv';
  $('add').hidden = isHot || isMyRoom || isSpecial || isMap;
  const sub = subTabs();
  $('sub').hidden = !sub;
  if (sub) {
    $('sub').style.gridTemplateColumns = 'repeat(' + (isMap ? 3 : sub.tabs.length) + ',1fr)';
    $('sub').innerHTML = sub.tabs
      .map(
        ([id, name]) =>
          '<button data-c="' + id + '" aria-pressed="' + (id === sub.now) + '">' + name + '</button>',
      )
      .join('');
  }
  $('srcs').innerHTML =
    '<option value="">모든 매체</option>' +
    newsSources
      .filter(tabFilter())
      .map(
        (s) =>
          '<option value="' +
          s.id +
          '">' +
          escapeHtml(s.name) +
          (currentTab === 'all' && s.type === 'video' ? ' 영상' : '') +
          '</option>',
      )
      .join('');
  $('srcs').value = sourceFilter;
  drawList();
}

// 지금 메뉴에 맞는 목록을 그립니다.
function drawList() {
  if (currentTab === 'ai') return drawAiList();
  if (currentTab === 'hot') return drawHotList();
  if (currentTab === 'my') return drawMyRoom();
  if (currentTab === 'mk') return drawMarketList();
  if (currentTab === 'rp') return drawReportList();
  if (currentTab === 'fc') return drawCheckList();
  if (currentTab === 'cd') return drawCards();
  if (currentTab === 'im') return drawImpactList();
  if (currentTab === 'wm') return drawMapList();
  if (currentTab === 'st') return drawShortsList();
  if (currentTab === 'kw') return drawTrendList();
  if (currentTab === 'lv') return drawLiveList();
  const list = filterNews();
  const S = list.slice(0, shownCount);
  $('more').hidden = list.length <= shownCount;
  $('when').textContent =
    updatedAt && currentTab === 'eco'
      ? {
          base: '처음이라면 여기서 차례로 시작해 보세요. ',
          kr: '한국 경제 채널의 새 영상이에요. ',
          world: '세계 경제 채널의 새 영상이에요. ',
        }[studyTab] +
        list.length +
        '개'
      : updatedAt
        ? formatTime(updatedAt) +
          ' 기준, 최근 3일 뉴스 ' +
          list.length +
          '개. 자동으로 업데이트돼요.' +
          (failedSources.length ? ' 못 가져온 곳: ' + failedSources.join(', ') : '')
        : '뉴스를 가져오는 중이에요';
  $('list').innerHTML =
    S.map((x) => newsRowHtml(x, 1)).join('') ||
    (updatedAt ? '<p class="hd">조건에 맞는 뉴스가 없어요.</p>' : '');
  removeBrokenImages($('list'));
  drawSelectBar();
  translateTitles(S);
}

// 핫한 이슈 목록.
function drawHotList() {
  $('more').hidden = true;
  drawSelectBar();
  const G = hotData.issues;
  $('when').textContent =
    (G.length ? formatTime(hotData.at) + ' 기준, 최근 24시간 동안 여러 매체가 다룬 순서예요.' : '') +
    (hotLoading ? ' 새 이슈를 정리하는 중이에요. 1분쯤 걸려요.' : '');
  $('list').innerHTML =
    G.map((g, i) => {
      const c = coverNews(g);
      return (
        '<div class="r ' +
        (currentId === g.id ? 'on' : '') +
        '" data-o="' +
        g.id +
        '"><span class="n">' +
        (i + 1) +
        '</span><div class="x"><button>' +
        escapeHtml(g.title) +
        '</button><small><b>' +
        g.outlets.length +
        '개 매체</b> ' +
        escapeHtml(g.outlets.slice(0, 3).join(', ')) +
        (g.outlets.length > 3 ? ' 등' : '') +
        '</small></div>' +
        (c ? thumbnailHtml(c) : '') +
        '</div>'
      );
    }).join('') ||
    (hotLoading
      ? ''
      : '<p class="hd err">' +
        escapeHtml(hotData.error || '아직 이슈가 없어요.') +
        ' 위의 새로 가져오기를 눌러 주세요.</p>');
  removeBrokenImages($('list'));
}
