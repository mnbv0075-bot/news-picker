// 뉴스와 주가: 뉴스가 주식시장에 어떤 길로 영향을 주는지 보여 줍니다.

// 소식 목록.
function drawImpactList() {
  $('more').hidden = true;
  drawSelectBar();
  const list = impactData.list;
  $('when').textContent =
    (list.length ? formatTime(impactData.at) + ' 기준, 주식시장에 영향을 줄 만한 소식이에요.' : '') +
    (impactLoading ? ' 뉴스를 읽고 정리하는 중이에요. 1분쯤 걸려요.' : '');
  const nm = (a) =>
    a
      .slice(0, 2)
      .map((o) => escapeHtml(o.name))
      .join(', ');
  $('list').innerHTML =
    list
      .map(
        (g) =>
          '<div class="r ' +
          (currentId === g.id ? 'on' : '') +
          '" data-o="' +
          g.id +
          '"><div class="x"><button>' +
          escapeHtml(g.title) +
          '</button>' +
          (g.up.length ? '<small><b class="up">도움</b> ' + nm(g.up) + '</small>' : '') +
          (g.down.length ? '<small><b class="dn">부담</b> ' + nm(g.down) + '</small>' : '') +
          '</div>' +
          (coverNews(g) ? thumbnailHtml(coverNews(g)) : '') +
          '</div>',
      )
      .join('') ||
    (impactLoading
      ? ''
      : '<p class="hd err">' +
        escapeHtml(impactData.error || '아직 정리한 소식이 없어요.') +
        ' 위의 새로 가져오기를 눌러 주세요.</p>');
  removeBrokenImages($('list'));
}

// 소식을 가져옵니다.
async function loadImpact(now) {
  if (impactLoading) return;
  const put = (d) => {
    impactData = d;
    for (const g of d.list) g.items = rememberNews(g.items);
    impactLoading = d.working;
    if (currentTab === 'im') {
      drawImpactList();
      if (
        innerWidth >= 900 &&
        d.list[0] &&
        !d.list.some((g) => g.id === currentId) &&
        !knownNews.has(currentId)
      )
        autoOpen(d.list[0].id);
    }
  };
  try {
    if (!impactData.list.length) {
      impactLoading = true;
      drawImpactList();
    }
    let r = await postJson('/api/impact', { now });
    let d = await r.json();
    if (!r.ok) throw Error(d.error);
    put(d);
    if (d.working) {
      r = await postJson('/api/impact', { wait: true });
      d = await r.json();
      if (!r.ok) throw Error(d.error);
      put(d);
    }
  } catch (e) {
    impactLoading = false;
    impactData.error = e.message === 'Failed to fetch' ? '서버에 연결하지 못했어요.' : e.message;
    if (currentTab === 'im') drawImpactList();
  }
}

// 소식 하나를 엽니다.
function openImpact(g) {
  const side = (a, t, c) =>
    a.length
      ? '<div class="sd ' +
        c +
        '"><h3>' +
        t +
        '</h3>' +
        a.map((o) => '<p><b>' + escapeHtml(o.name) + '</b><br>' + escapeHtml(o.why) + '</p>').join('') +
        '</div>'
      : '';
  $('page').innerHTML =
    '<span class="tag">뉴스가 주가로 이어지는 길</span><h1>' +
    escapeHtml(g.title) +
    '</h1><p class="nw">' +
    escapeHtml(g.news) +
    '</p><ol class="st">' +
    g.steps.map((s) => '<li>' + escapeHtml(s) + '</li>').join('') +
    '</ol><div class="sds">' +
    side(g.up, '도움을 받을 수 있는 곳', 'u') +
    side(g.down, '부담을 받을 수 있는 곳', 'd') +
    '</div>' +
    (g.real ? '<div class="box"><h3>보도된 시장 반응</h3><p>' + escapeHtml(g.real) + '</p></div>' : '') +
    (g.watch
      ? '<div class="box"><h3>반대로 갈 수도 있어요</h3><p>' + escapeHtml(g.watch) + '</p></div>'
      : '') +
    '<p class="tvn">AI가 뉴스와 일반적인 경제 원리로 정리한 공부 자료예요. 실제 주가는 다르게 움직일 수 있고, 투자 권유가 아니에요.</p><div class="rel"><h2>근거 뉴스</h2>' +
    g.items.map((x) => newsRowHtml(x)).join('') +
    '</div>';
  translateTitles(g.items);
}
