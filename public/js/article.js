// 오른쪽 읽기 화면: 뉴스와 이슈를 열고 AI의 요약과 번역을 보여 줍니다.

// 설명 난이도 단추.
const levelButtonsHtml = () =>
  '<div class="seg" id="lv" role="group" aria-label="설명 방식">' +
  [
    ['normal', '보통으로'],
    ['easy', '아주 쉽게'],
    ['short', '짧게'],
  ]
    .map(
      ([k, n]) => '<button data-l="' + k + '" aria-pressed="' + (k === explainLevel) + '">' + n + '</button>',
    )
    .join('') +
  '</div>';

// 주소(#id)를 바꿔 화면을 엽니다. run이 있으면 요약도 바로 시작합니다.
const goTo = (id, run) => {
  runAfterOpen = run ? id : '';
  if (location.hash === '#' + id) handleRoute();
  else location.hash = id;
};

// id로 핫한 이슈를 찾습니다.
const findIssue = (id) => hotData.issues.find((g) => g.id === id);

// id가 무엇인지 알아내 알맞은 화면을 엽니다. 모르는 id면 false를 돌려줍니다.
function showPage(id) {
  const x = knownNews.get(id);
  const g = findIssue(id);
  const many = id === 'many' && selectedNews.size;
  const mk = markets.find((m) => m.id === id);
  const mo = id?.startsWith('mo-');
  const im = impactData.list.find((v) => v.id === id);
  const rp = /^r[dwm]\d{4}-\d\d-\d\d$/.test(id || '');
  const fc = /^fc[0-9a-f]{12}$/.test(id || '');
  const lv = isLiveId(id);
  const kw = isTrendId(id);
  const st = isShortsId(id);
  const wm = isPlaceId(id) || (id === 'wm' && isWide());
  const ai = isAiId(id);
  if (!ai && !lv && !kw && !st && !wm && !fc && !rp && !x && !g && !many && !mk && !mo && !im) return false;
  const was = currentId;
  if (!st) stopShorts();
  streamControl?.abort();
  if (reader?.mode === 'page' && reader.id !== id) stopReading();
  currentId = id;
  document.body.classList.toggle('aion', ai);
  if (ai && !$('chat').hidden) openChat(false);
  $('rdp').hidden = st;
  for (const b of rankingBox.querySelectorAll('[data-ro]'))
    b.setAttribute('aria-current', b.dataset.ro === id);
  for (const e of $('list').querySelectorAll('.r')) e.classList.toggle('on', e.dataset.o === id);
  $('right').scrollTop = 0;
  if (!$('chat').hidden) setTimeout(drawContext);
  ai
    ? openAiRoom(id)
    : lv
      ? openLiveIssue(id)
      : kw
        ? openTrend(id)
        : st
          ? openShorts(id)
          : wm
            ? openPlace(id)
            : fc
              ? openCheck(id)
              : rp
                ? openReport(id)
                : mk
                  ? openMarket(mk)
                  : mo
                    ? openMarketOverview(id.slice(3))
                    : im
                      ? openImpact(im)
                      : g
                        ? openIssue(g)
                        : many
                          ? openSelected()
                          : openArticle(x);
  if (x?.place && isPlaceId(was) && currentTab === 'wm') {
    $('page').insertAdjacentHTML('afterbegin', '<button id="wmb">지도로 돌아가기</button>');
    $('wmb').onclick = () => goTo(was);
  }
  removeBrokenImages($('page'));
  return true;
}

// 주소가 바뀌면 알맞은 화면을 엽니다.
function handleRoute() {
  const id = location.hash.slice(1);
  if (!id && history.state?.start) return openStart();
  const ok = id && showPage(id);
  if (ok && startOpen) {
    closeStart();
    drawScreen();
  }
  if (!ok) {
    if (!isWide()) document.body.classList.remove('aion');
    stopShorts();
    if (reader?.mode === 'page') stopReading();
  }
  if (ok && !document.body.classList.contains('reading')) listScroll = scrollY;
  document.body.classList.toggle('reading', !!ok);
  if (innerWidth < 900) scrollTo(0, ok ? 0 : listScroll);
  if (ok && runAfterOpen === id) $('run').click();
  runAfterOpen = '';
  if (!ok && pendingNews) offerPending();
}

// 이슈에서 가장 많이 나온 낱말이 든 제목일수록 중심 기사로 보고, 매체마다 하나씩 먼저 보여 줍니다.
const splitWords = (t) => [
  ...new Set(
    t
      .toLowerCase()
      .replace(/\[[^\]]*\]/g, ' ')
      .split(/[^0-9a-z가-힣一-龥ァ-ヴー]+/)
      .map((w) => w.replace(/(에서|으로|에게|까지|부터|이|가|은|는|을|를|의|에|로|도|와|과)$/, ''))
      .filter((w) => w.length > (/^[a-z]+$/.test(w) ? 3 : 1)),
  ),
];

function sortByOutlet(list) {
  const dup = new Set();
  const U = list.filter((x) => {
    const k = x.name + x.title;
    return !dup.has(k) && dup.add(k);
  });
  const f = {};
  for (const x of U) for (const w of splitWords(x.title)) f[w] = (f[w] || 0) + 1;
  const sc = new Map(
    U.map((x) => {
      const w = splitWords(x.title);
      return [
        x.id,
        (w.reduce((n, v) => n + f[v], 0) / (w.length + 4)) *
          (x.type === 'video' ? 0.6 : 1) *
          (x.region === 'kr' ? 1.3 : 1),
      ];
    }),
  );
  const seen = new Set();
  const A = [];
  const B = [];
  for (const x of U.sort((p, q) => sc.get(q.id) - sc.get(p.id)))
    seen.has(x.name) ? B.push(x) : (seen.add(x.name), A.push(x));
  return A.concat(B);
}

// 핫한 이슈 하나를 엽니다.
function openIssue(g) {
  const c = coverNews(g);
  const list = sortByOutlet(g.items);
  $('page').innerHTML =
    '<span class="tag">' +
    g.outlets.length +
    '개 매체가 다룬 이슈</span><h1>' +
    escapeHtml(g.title) +
    '</h1><p class="meta">' +
    escapeHtml(g.outlets.join(', ')) +
    '</p>' +
    (c && c.type === 'article'
      ? '<img class="lead" src="' + escapeHtml(c.image) + '" alt="" referrerpolicy="no-referrer">'
      : '') +
    '<div class="do">' +
    levelButtonsHtml() +
    '<button class="k" id="run">이 이슈 한 번에 요약하기</button></div><div id="sum" class="box" aria-live="polite" hidden></div><div class="rel"><h2>매체별 뉴스 ' +
    list.length +
    '개</h2><div id="gl"></div><button id="gm" style="width:100%;margin-top:10px">더 보기</button></div>';
  let n = 0;
  const add = () => {
    const P = list.slice(n, (n += 12));
    $('gl').insertAdjacentHTML('beforeend', P.map((x) => newsRowHtml(x)).join(''));
    $('gm').hidden = n >= list.length;
    removeBrokenImages($('gl'));
    translateTitles(P);
  };
  $('gm').onclick = add;
  add();
  bindLeadImage();
  bindSummaryButton(list.slice(0, 6).map((x) => x.id));
}

// 고른 뉴스 여러 개를 함께 엽니다.
function openSelected() {
  const list = [...selectedNews.values()];
  $('page').innerHTML =
    '<h1>고른 뉴스 ' +
    list.length +
    '개</h1><div class="do">' +
    levelButtonsHtml() +
    '<button class="k" id="run">묶어서 요약하기</button></div><div id="sum" class="box" aria-live="polite" hidden></div><div class="rel">' +
    list.map((x) => newsRowHtml(x)).join('') +
    '</div>';
  bindSummaryButton(list.map((x) => x.id));
}

// 큰 사진이 열리지 않으면 뺍니다.
const bindLeadImage = () => {
  const i = $('page').querySelector('.lead');
  if (i) i.onerror = () => i.remove();
};

// 기사나 영상 하나를 엽니다.
function openArticle(x) {
  const w = x.region === 'world';
  const vid = x.type === 'video';
  const E = x.group === 'eco';
  $('page').innerHTML =
    '<span class="tag">' +
    escapeHtml(x.name) +
    '</span><h1 data-ti="' +
    x.id +
    '">' +
    escapeHtml(titleOf(x)) +
    '</h1>' +
    (w ? '<p class="org">' + escapeHtml(x.title) + '</p>' : '') +
    (x.noTime
      ? ''
      : '<p class="meta">' +
        new Date(x.time).toLocaleString('ko-KR', {
          month: 'long',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          ...(E && { year: 'numeric' }),
        }) +
        '</p>') +
    '<div class="sv"><button id="save"></button><span id="smsg" class="err" role="status"></span></div>' +
    (vid
      ? '<div class="vid"><iframe src="https://www.youtube-nocookie.com/embed/' +
        escapeHtml(x.video) +
        (w ? '?cc_load_policy=1&amp;cc_lang_pref=ko&amp;hl=ko' : '') +
        '" title="' +
        escapeHtml(x.title) +
        '" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>'
      : x.image
        ? '<img class="lead" src="' + escapeHtml(x.image) + '" alt="" referrerpolicy="no-referrer">'
        : '') +
    '<div class="do">' +
    levelButtonsHtml() +
    '<button class="k" id="run">' +
    (E ? '쉽게 배우기' : '요약하고 설명하기') +
    '</button><div class="t2"><select id="to" aria-label="번역할 언어"><option value="ko">한국어로</option><option value="en">영어로</option><option value="ja">일본어로</option><option value="zh">중국어로</option></select><button id="trans">' +
    (vid ? '설명 번역하기' : '전체 번역하기') +
    '</button><a href="' +
    escapeHtml(x.url) +
    '" target="_blank" rel="noopener">' +
    (vid ? '유튜브에서 보기' : '원문 보기') +
    '</a></div>' +
    (E ? '' : '<button id="fcgo">사실 확인하기</button>') +
    '</div><div id="fcb"></div>' +
    (vid
      ? '<details><summary>영상에서 한 말까지 요약하거나 번역하려면</summary><p>유튜브 설명란의 "스크립트 표시"를 눌러 나온 글을 복사해 붙여넣으세요. 넣지 않으면 영상 설명과 비슷한 기사만 써요.</p><textarea id="script" aria-label="영상 스크립트"></textarea></details>'
      : '') +
    '<div id="sum" class="box" aria-live="polite" hidden></div><div id="tr" class="box" aria-live="polite" hidden></div><div id="memo" class="box" hidden><h3>내 메모</h3><textarea id="note" aria-label="내 메모" placeholder="배운 것이나 궁금한 것을 적어 두세요"></textarea><p class="n" id="nst" role="status">자동으로 저장돼요.</p></div>' +
    (x.desc ? '<p class="desc">' + escapeHtml(x.desc) + (x.desc.length >= 600 ? '…' : '') + '</p>' : '') +
    '<div class="rel" id="rel"></div>';
  bindLeadImage();
  $('to').value = w ? 'ko' : 'en';
  bindSummaryButton([x.id], x);
  if (!E) bindCheckButton(x);
  const R = findSaved(x.id);
  const tx = { ...R?.texts, ...aiTexts[x.id] };
  drawSaveButton(x);
  $('save').onclick = () => toggleSave(x);
  $('note').value = R?.note || '';
  let nt;
  $('note').oninput = (e) => {
    const v = e.target.value;
    const st = $('nst');
    st.textContent = '저장하는 중이에요.';
    clearTimeout(nt);
    nt = setTimeout(
      () =>
        updateMyRoom({ op: 'note', id: x.id, note: v }).then(
          () => (st.textContent = '저장했어요.'),
          () => (st.textContent = '메모를 저장하지 못했어요. 서버가 켜져 있는지 확인해 주세요.'),
        ),
      500,
    );
  };
  for (const [k, b] of [
    [E ? 'study' : 'sum', 'sum'],
    ['tr', 'tr'],
  ])
    if (tx[k]) {
      $(b).hidden = false;
      $(b).innerHTML =
        markdownToHtml(tx[k]) + '<p class="n">전에 만든 ' + (k === 'tr' ? '번역' : '설명') + '이에요.</p>';
    }
  if (myRoom.seen[0]?.item.id !== x.id) updateMyRoom({ op: 'seen', id: x.id }).catch(() => {});
  $('trans').onclick = () =>
    streamAnswer(
      $('trans'),
      $('tr'),
      '/api/translate',
      { id: x.id, to: $('to').value, script: $('script')?.value },
      '번역하고 있어요. 긴 기사는 1분 가까이 걸릴 수 있어요.',
      keepAiText(x.id, 'tr'),
    );
  translateTitles([x]);
  fetch('/api/related?id=' + encodeURIComponent(x.id))
    .then((r) => r.json())
    .then((list) => {
      if (currentId !== x.id || !list.length) return;
      list = rememberNews(list);
      $('rel').innerHTML =
        '<h2>' + (E ? '관련 뉴스' : '비슷한 기사') + '</h2>' + list.map((y) => newsRowHtml(y)).join('');
      removeBrokenImages($('rel'));
      translateTitles(list);
    })
    .catch(() => {});
}

// 난이도 단추를 연결합니다.
const bindLevelButtons = () => {
  $('lv').onclick = (e) => {
    const l = e.target.dataset.l;
    if (!l) return;
    explainLevel = l;
    setting('level', l);
    for (const b of $('lv').children) b.setAttribute('aria-pressed', b.dataset.l === l);
  };
};

// 요약 단추를 연결합니다.
function bindSummaryButton(ids, x) {
  const E = x?.group === 'eco';
  bindLevelButtons();
  $('run').onclick = () =>
    streamAnswer(
      $('run'),
      $('sum'),
      E ? '/api/teach' : '/api/summary',
      { ids, id: ids[0], level: explainLevel, script: $('script')?.value },
      (E ? '공부할 내용을 준비하고' : '뉴스를 읽고 정리하고') + ' 있어요. 보통 10~40초 걸려요.',
      x && keepAiText(x.id, E ? 'study' : 'sum'),
    );
}

// **강조**를 굵은 글씨로 바꿉니다.
const boldToHtml = (s) => escapeHtml(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

// AI가 쓴 글(제목, 목록, 문단)을 HTML로 바꿉니다.
function markdownToHtml(t) {
  let o = '';
  let ul = 0;
  for (const l of t.split('\n')) {
    const s = l.trim();
    const b = /^[-*] /.test(s);
    if (!b && ul) {
      o += '</ul>';
      ul = 0;
    }
    if (!s) continue;
    if (/^#+ /.test(s)) o += '<h3>' + boldToHtml(s.replace(/^#+ /, '')) + '</h3>';
    else if (b) {
      if (!ul) {
        o += '<ul>';
        ul = 1;
      }
      o += '<li>' + boldToHtml(s.slice(2)) + '</li>';
    } else o += '<p>' + boldToHtml(s) + '</p>';
  }
  return o + (ul ? '</ul>' : '');
}

// [1] 같은 근거 번호를 누를 수 있는 단추로 바꿉니다.
const linkReferences = (html, refs) =>
  html.replace(/\[(\d{1,2}(?:\s*,\s*\d{1,2})*)\]/g, (_, s) =>
    s
      .split(',')
      .map((n) =>
        knownNews.has(refs[n - 1])
          ? '<button class="rf" data-o="' +
            refs[n - 1] +
            '" title="' +
            escapeHtml(titleOf(knownNews.get(refs[n - 1]))) +
            '">' +
            +n +
            '</button>'
          : '',
      )
      .join(''),
  );

// 글에 실제로 쓰인 근거 번호를 모읍니다.
const usedReferences = (t, refs) =>
  [
    ...new Set(
      [...t.matchAll(/\[(\d{1,2}(?:\s*,\s*\d{1,2})*)\]/g)].flatMap((m) => m[1].split(',').map(Number)),
    ),
  ]
    .filter((n) => knownNews.has(refs[n - 1]))
    .slice(0, 6);

// AI 답과 출처 목록.
const answerHtml = (t, refs) =>
  linkReferences(markdownToHtml(t), refs) +
  (usedReferences(t, refs).length
    ? '<div class="src">' +
      usedReferences(t, refs)
        .map(
          (n) =>
            '<button data-o="' +
            refs[n - 1] +
            '">' +
            n +
            '. ' +
            escapeHtml(knownNews.get(refs[n - 1]).name) +
            ': ' +
            escapeHtml(titleOf(knownNews.get(refs[n - 1]))) +
            '</button>',
        )
        .join('') +
      '</div>'
    : '');

// AI 답을 오는 대로 화면에 보여 줍니다. 다시 누르면 멈춥니다.
async function streamAnswer(btn, box, url, data, msg, done) {
  if (btn.dataset.on) {
    streamControl.abort();
    return;
  }
  streamControl?.abort();
  const c = (streamControl = new AbortController());
  const old = btn.textContent;
  btn.dataset.on = 1;
  btn.textContent = '멈추기';
  box.hidden = false;
  box.innerHTML = '<p>' + msg + '</p>';
  if (box.getBoundingClientRect().top > innerHeight - 140) box.scrollIntoView({ block: 'center' });
  let t = '';
  try {
    const r = await postJson(url, data, c.signal);
    if (!r.ok) throw Error((await r.json()).error);
    const rf = JSON.parse(r.headers.get('x-refs') || '[]');
    const rd = r.body.pipeThrough(new TextDecoderStream()).getReader();
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      t += value;
      box.innerHTML = linkReferences(markdownToHtml(t), rf);
    }
    done?.(t);
    box.insertAdjacentHTML(
      'beforeend',
      '<p class="n">AI가 만든 ' +
        (url.includes('trans') ? '번역' : url.includes('teach') ? '설명' : '요약') +
        '이라 틀릴 수 있어요. 중요한 내용은 원문에서 확인하세요.</p>',
    );
  } catch (e) {
    box.innerHTML =
      markdownToHtml(t) +
      (c.signal.aborted
        ? '<p>멈췄어요.</p>'
        : '<p class="err">' +
          escapeHtml(e.message === 'Failed to fetch' ? '서버에 연결하지 못했어요.' : e.message) +
          '</p>');
  } finally {
    if (streamControl === c) streamControl = null;
    delete btn.dataset.on;
    btn.textContent = old;
  }
}
