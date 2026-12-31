// 이슈 보고서: AI가 쓴 일간, 주간, 월간 보고서.

// 보고서 종류 이름
const REPORT_KINDS = { day: '일간', week: '주간', month: '월간' };

// 아직 기간이 끝나지 않은 보고서의 이름
const CURRENT_REPORT_NAMES = {
  day: '오늘의 이슈 보고서',
  week: '이번 주 이슈 보고서',
  month: '이번 달 이슈 보고서',
};

// 보고서 제목.
const reportName = (r) =>
  reportData.now.some((n) => n.id === r.id) ? CURRENT_REPORT_NAMES[r.kind] : r.name + ' 이슈 보고서';

// 무엇으로 정리한 보고서인지 알려 주는 말.
const reportSummary = (r) =>
  r.kind === 'day' ? '뉴스 ' + r.count + '개로 정리' : r.days + '일치 보고서로 정리';

// 보고서 목록.
function drawReportList() {
  $('more').hidden = true;
  drawSelectBar();
  $('when').textContent = reportLoading
    ? 'AI가 보고서를 쓰고 있어요. 1~3분 걸려요. 다른 화면을 봐도 괜찮아요.'
    : 'AI가 스스로 써서 모아 둬요. 지금까지 ' + reportData.list.length + '개예요.';
  const ok = (k) => reportTab === 'all' || reportTab === k;
  const isNow = (r) => reportData.now.some((n) => n.id === r.id);
  const ord = { day: 0, week: 1, month: 2 };
  const list = reportData.list.filter((r) => ok(r.kind));
  const A = list.filter(isNow).sort((a, b) => ord[a.kind] - ord[b.kind]);
  const B = list.filter((r) => !isNow(r));
  const one = (r) =>
    '<div class="r ' +
    (currentId === r.id ? 'on' : '') +
    '" data-o="' +
    r.id +
    '"><div class="x"><button>' +
    escapeHtml(reportName(r)) +
    '</button><small>' +
    escapeHtml(isNow(r) ? r.name + ', ' + formatTime(r.at) + ' 업데이트' : reportSummary(r)) +
    '</small><small>' +
    escapeHtml(r.top.join(' / ')) +
    '</small></div><span class="go">' +
    REPORT_KINDS[r.kind] +
    '</span></div>';
  const miss = reportData.now
    .filter((n) => !n.ready && ok(n.kind))
    .map(
      (n) =>
        '<p class="meta rpm">' +
        CURRENT_REPORT_NAMES[n.kind] +
        (reportLoading
          ? '를 쓰고 있어요.'
          : n.kind === 'day'
            ? '는 뉴스가 더 모이면 써요.'
            : '는 일간 보고서가 생기면 써요.') +
        '</p>',
    )
    .join('');
  $('list').innerHTML =
    alarmButtonHtml() +
    (reportData.error && !reportLoading ? '<p class="hd err">' + escapeHtml(reportData.error) + '</p>' : '') +
    miss +
    A.map(one).join('') +
    (B.length ? '<h3 class="rph">지난 보고서</h3>' + B.map(one).join('') : '');
}

// 보고서 목록을 가져옵니다. 쓰는 중이면 8초마다 다시 묻습니다.
async function loadReports(now) {
  const put = (d) => {
    reportData = d;
    reportLoading = d.working;
    for (const r of d.list) if (reportCache.get(r.id)?.at !== r.at) reportCache.delete(r.id);
    if (currentTab === 'rp') {
      drawReportList();
      const f = d.now.find((n) => n.ready) || d.list[0];
      if (innerWidth >= 900 && f && !/^r[dwm]\d/.test(currentId) && !knownNews.has(currentId)) autoOpen(f.id);
      else if (
        /^r[dwm]\d/.test(currentId) &&
        d.list.some((r) => r.id === currentId) &&
        !reportCache.has(currentId)
      )
        openReport(currentId);
    }
  };
  if (reportLoading) return;
  try {
    let r = await postJson('/api/reports', {
      now: now && (/^r[dwm]\d/.test(currentId) ? currentId : reportData.now[0]?.id),
    });
    let d = await r.json();
    if (!r.ok) throw Error(d.error);
    put(d);
    while (reportLoading) {
      await new Promise((ok) => setTimeout(ok, 8000));
      r = await postJson('/api/reports', {});
      d = await r.json();
      if (!r.ok) throw Error(d.error);
      put(d);
    }
  } catch (e) {
    reportLoading = false;
    reportData.error = e.message === 'Failed to fetch' ? '서버에 연결하지 못했어요.' : e.message;
    if (currentTab === 'rp') drawReportList();
  }
}

// 보고서 하나를 엽니다.
async function openReport(id) {
  let r = reportCache.get(id);
  if (!r) {
    if (!$('page').querySelector('.rpt'))
      $('page').innerHTML = '<p class="meta">보고서를 불러오고 있어요.</p>';
    try {
      const a = await fetch('/api/report?id=' + id);
      r = await a.json();
      if (!a.ok) throw Error(r.error);
    } catch (e) {
      if (currentId === id)
        $('page').innerHTML =
          '<p class="err">' +
          escapeHtml(e.message === 'Failed to fetch' ? '서버에 연결하지 못했어요.' : e.message) +
          '</p>';
      return;
    }
    r.refs = rememberNews(r.refs);
    reportCache.set(id, r);
  }
  if (currentId !== id) return;
  if (!reportData.now.length)
    try {
      reportData = await (await postJson('/api/reports', {})).json();
      if (currentId !== id) return;
    } catch {}
  const used = new Set(
    [...r.text.matchAll(/\[(\d{1,2}(?:\s*,\s*\d{1,2})*)\]/g)].flatMap((m) => m[1].split(',').map(Number)),
  );
  const R = r.refs.filter((x, i) => used.has(i + 1));
  $('page').innerHTML =
    '<span class="tag">' +
    REPORT_KINDS[r.kind] +
    ' 보고서</span><h1>' +
    escapeHtml(reportName(r)) +
    '</h1><p class="meta">' +
    escapeHtml(r.name) +
    '. ' +
    reportSummary(r) +
    '. ' +
    new Date(r.at).toLocaleString('ko-KR', {
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }) +
    (r.final ? ' 완성' : ' 업데이트, 기간이 끝날 때까지 계속 고쳐 써요') +
    '.</p>' +
    (r.issues.length
      ? '<div class="rpb"><h2>많이 보도된 이슈</h2>' +
        r.issues
          .slice(0, 6)
          .map(
            (g) =>
              '<div class="b1"><span>' +
              escapeHtml(g.title) +
              '</span><b>' +
              g.outlets +
              '곳</b><i style="width:' +
              Math.round((g.outlets / r.issues[0].outlets) * 100) +
              '%"></i></div>',
          )
          .join('') +
        '</div>'
      : '') +
    '<div class="box rpt">' +
    linkReferences(
      markdownToHtml(r.text),
      r.refs.map((x) => x.id),
    ) +
    '</div><p class="tvn">AI가 모아 둔 뉴스로 쓴 보고서예요. 틀릴 수 있으니 중요한 내용은 번호를 눌러 원문을 확인하세요.</p><button id="rpp">인쇄하거나 PDF로 저장</button><div class="rel"><h2>근거 뉴스 ' +
    R.length +
    '개</h2>' +
    R.map((x) => newsRowHtml(x)).join('') +
    '</div>';
  removeBrokenImages($('page'));
  $('rpp').onclick = () => print();
}
