// 사실 확인: 주장마다 다른 매체와 공식 자료에서 근거를 찾아 견줍니다.

// 판정 이름
const VERDICT_NAMES = {
  support: '근거 확인됨',
  refute: '사실과 다름',
  mixed: '엇갈림',
  unknown: '판단 보류',
};

let checkData = { list: [], exam: {} }; // 확인한 기록과 시험 결과
let checkInput = ''; // 입력 칸에 적은 글
let checkingText = ''; // 지금 확인하는 글
let checkError = ''; // 오류 말

// 판정 이름표.
const verdictHtml = (v) => '<span class="fv ' + v + '">' + VERDICT_NAMES[v] + '</span>';

// 날짜를 "2026년 1월 1일"처럼 씁니다.
const formatDate = (t) =>
  t ? new Date(t).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' }) : '';

// 웹 주소만 통과시킵니다.
const safeUrl = (u) => (/^https?:\/\//.test(u || '') ? escapeHtml(u) : '');

// 새 기록을 맨 앞에 넣습니다.
const addCheckRecord = (r) => {
  checkData.list = [r, ...checkData.list.filter((x) => x.id !== r.id)];
};

// 서버에 사실 확인을 부탁합니다.
const postCheck = async (b) => {
  const r = await postJson('/api/check', b);
  const d = await r
    .json()
    .catch(() => ({ error: '시간이 너무 오래 걸렸어요. 잠시 뒤 기록을 확인해 주세요.' }));
  if (!r.ok || d.error) throw Error(d.error);
  return d;
};

// 오류를 사용자가 읽을 말로 바꿉니다.
const checkErrorText = (e) => (e.message === 'Failed to fetch' ? '서버에 연결하지 못했어요.' : e.message);

// 확인한 기록을 가져옵니다.
async function loadChecks() {
  try {
    const r = await fetch('/api/checks');
    if (!r.ok) throw 0;
    checkData = await r.json();
  } catch {
    checkError = '기록을 불러오지 못했어요.';
  }
  if (currentTab === 'fc') drawCheckList();
}

// 연습 문제 점수와 내가 한 평가를 글로 씁니다.
function examScoreText() {
  const V = checkData.list.flatMap((r) => Object.values(r.votes || {}));
  const ok = V.filter((v) => v === 'ok').length;
  const x = checkData.exam[window.CLOUD ? 'cloud' : 'pc'] || checkData.exam.cloud || checkData.exam.pc;
  return (
    (x
      ? '정답을 아는 연습 문제 ' +
        x.cases +
        '개를 ' +
        x.now.total / x.cases +
        '번씩 풀어 ' +
        x.now.total +
        '개 중 ' +
        x.now.right +
        '개를 맞혔어요. 실제 뉴스는 더 어려워 더 틀릴 수 있어요. '
      : '') + (V.length ? '내가 평가한 ' + V.length + '건 가운데 ' + ok + '건이 맞았어요.' : '')
  );
}

// 입력 칸과 확인한 기록.
function drawCheckList() {
  $('more').hidden = true;
  drawSelectBar();
  $('when').textContent = '기사 주소나 글을 넣으면 다른 매체와 공식 자료에서 근거를 찾아 비교해요.';
  const f = document.activeElement?.id === 'fct';
  const p = f && $('fct').selectionStart;
  $('list').innerHTML =
    '<form id="fcf"><textarea id="fct" aria-label="확인할 내용" maxlength="12000" placeholder="확인하고 싶은 문장, 받은 글, 기사 주소를 붙여 넣으세요">' +
    escapeHtml(checkInput) +
    '</textarea><button class="k" ' +
    (checkingText ? 'disabled' : '') +
    '>' +
    (checkingText ? '근거를 찾고 있어요' : '사실 확인하기') +
    '</button></form>' +
    (checkingText ? '<p class="fx" role="status">보통 20초~1분 걸려요. 다른 화면을 봐도 괜찮아요.</p>' : '') +
    (checkError ? '<p class="fx err" role="alert">' + escapeHtml(checkError) + '</p>' : '') +
    (examScoreText() ? '<p class="fx">' + examScoreText() + '</p>' : '') +
    (checkData.list.length
      ? '<h3 class="rph">확인한 기록</h3>' +
        checkData.list
          .map(
            (r) =>
              '<div class="r ' +
              (currentId === r.id ? 'on' : '') +
              '" data-o="' +
              r.id +
              '"><div class="x"><button>' +
              escapeHtml(r.from.title) +
              '</button><small>' +
              escapeHtml(r.from.name) +
              ', ' +
              timeAgo({ time: r.at }) +
              '</small></div>' +
              (r.claims.length ? verdictHtml(worstVerdict(r)) : '') +
              '</div>',
          )
          .join('')
      : '');
  if (f) {
    $('fct').focus();
    $('fct').setSelectionRange(p, p);
  }
  $('fct').oninput = (e) => {
    checkInput = e.target.value;
  };
  $('fcf').onsubmit = async (e) => {
    e.preventDefault();
    const t = checkInput.trim();
    if (!t || checkingText) return;
    checkError = '';
    checkingText = t;
    drawCheckList();
    try {
      const r = await postCheck({ text: t });
      addCheckRecord(r);
      checkInput = '';
      checkingText = '';
      if (currentTab === 'fc') {
        drawCheckList();
        goTo(r.id);
      }
    } catch (x) {
      checkError = checkErrorText(x);
    }
    checkingText = '';
    if (currentTab === 'fc') drawCheckList();
  };
}

// 목록에는 가장 조심해야 할 판정을 보여 줍니다.
const worstVerdict = (r) =>
  ['refute', 'mixed', 'unknown', 'support'].find((v) => r.claims.some((c) => c.verdict === v));

// 근거 하나.
const evidenceHtml = (e, k) =>
  '<a class="fe" href="' +
  safeUrl(e.url) +
  '" target="_blank" rel="noopener"><b><span class="' +
  (k === 'support' ? 's1' : 's0') +
  '">' +
  (k === 'support' ? '맞다는 근거' : '다르다는 근거') +
  '</span> ' +
  escapeHtml(e.name) +
  (e.kind === 'official' ? ' (공식 자료)' : '') +
  (e.time ? ', ' + formatDate(e.time) : '') +
  '</b>' +
  escapeHtml(e.title) +
  '<q>' +
  escapeHtml(e.quote) +
  '</q></a>';

// 주장별 판정 결과.
const checkResultHtml = (r) =>
  r.claims
    .map(
      (c, i) =>
        '<section class="fc1">' +
        verdictHtml(c.verdict) +
        '<h3>' +
        escapeHtml(c.claim) +
        '</h3>' +
        (c.why ? '<p>' + escapeHtml(c.why) + '</p>' : '') +
        (c.note ? '<p class="nt">' + escapeHtml(c.note) + '</p>' : '') +
        c.evidence.map((e) => evidenceHtml(e, e.stance)).join('') +
        (c.more.length
          ? '<details><summary>함께 살펴본 자료 ' +
            c.more.length +
            '개</summary>' +
            c.more
              .map(
                (e) =>
                  '<a href="' +
                  safeUrl(e.url) +
                  '" target="_blank" rel="noopener">' +
                  escapeHtml(e.name) +
                  ': ' +
                  escapeHtml(e.title) +
                  '</a>',
              )
              .join('') +
            '</details>'
          : '') +
        '<div class="fg" role="group" aria-label="이 판정 평가">이 판정이 맞나요?<button data-fv="ok" data-r="' +
        r.id +
        '" data-n="' +
        i +
        '" aria-pressed="' +
        (r.votes?.[i] === 'ok') +
        '">맞아요</button><button data-fv="bad" data-r="' +
        r.id +
        '" data-n="' +
        i +
        '" aria-pressed="' +
        (r.votes?.[i] === 'bad') +
        '">틀려요</button></div></section>',
    )
    .join('') +
  (r.claims.length
    ? ''
    : '<p class="box">다른 자료로 확인할 수 있는 주장을 찾지 못했어요. 의견이나 전망은 맞고 틀림을 가리지 않아요.</p>') +
  (r.skipped.length
    ? '<details><summary>확인하지 않은 내용 ' +
      r.skipped.length +
      '개</summary>' +
      r.skipped
        .map((s) => '<p>' + escapeHtml(s.text) + (s.why ? ' (' + escapeHtml(s.why) + ')' : '') + '</p>')
        .join('') +
      '</details>'
    : '') +
  '<p class="tvn">AI가 찾은 자료만으로 판단해서 틀릴 수 있어요. <b>판단 보류</b>는 거짓이라는 뜻이 아니라 근거가 부족하다는 뜻이에요. 중요한 내용은 근거를 눌러 원문을 확인하세요.</p>';

// 확인한 기록 하나를 엽니다.
async function openCheck(id) {
  let r = checkData.list.find((x) => x.id === id);
  if (!r) {
    $('page').innerHTML = '<p class="meta">기록을 불러오고 있어요.</p>';
    await loadChecks();
    if (currentId !== id) return;
    r = checkData.list.find((x) => x.id === id);
    if (!r) {
      $('page').innerHTML = '<p class="err">확인한 기록을 찾지 못했어요.</p>';
      return;
    }
  }
  $('page').innerHTML =
    '<span class="tag">사실 확인</span><h1>' +
    escapeHtml(r.from.title) +
    '</h1><p class="meta">' +
    escapeHtml(r.from.name) +
    '. ' +
    new Date(r.at).toLocaleString('ko-KR', {
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }) +
    '에 확인했어요.' +
    (safeUrl(r.from.url)
      ? ' <a href="' + safeUrl(r.from.url) + '" target="_blank" rel="noopener">원문 보기</a>'
      : '') +
    '</p>' +
    checkResultHtml(r) +
    '<button id="fcd" style="margin-top:14px">이 기록 지우기</button>';
  $('fcd').onclick = async () => {
    if (!confirm('이 확인 기록을 지울까요?')) return;
    try {
      checkData.list = (await postCheck({ op: 'remove', id })).list;
      if (currentTab === 'fc') drawCheckList();
      if (innerWidth < 900) location.hash = '';
      else $('page').innerHTML = '<p class="meta">기록을 지웠어요.</p>';
    } catch (e) {
      alert(checkErrorText(e));
    }
  };
}

// 판정이 맞는지 평가합니다.
async function voteCheck(b) {
  const { r, n, fv } = b.dataset;
  const on = b.getAttribute('aria-pressed') === 'true';
  b.disabled = true;
  try {
    checkData.list = (await postCheck({ op: 'vote', id: r, n, v: on ? '' : fv })).list;
    for (const o of b.parentNode.querySelectorAll('button')) o.setAttribute('aria-pressed', !on && o === b);
    if (currentTab === 'fc') drawCheckList();
  } catch (e) {
    alert(checkErrorText(e));
  }
  b.disabled = false;
}

// 기사 화면의 "사실 확인하기" 단추를 연결합니다.
function bindCheckButton(x) {
  $('fcgo').onclick = async () => {
    const b = $('fcgo');
    const o = $('fcb');
    b.disabled = true;
    b.textContent = '근거를 찾고 있어요';
    o.innerHTML =
      '<p class="meta" role="status">다른 매체와 공식 자료를 찾아 비교하고 있어요. 보통 20초~1분 걸려요.</p>';
    let r;
    let e;
    try {
      r = await postCheck({ id: x.id, again: b.dataset.done === '1' });
      addCheckRecord(r);
    } catch (v) {
      e = v;
    }
    if (currentTab === 'fc') drawCheckList();
    if (!o.isConnected) return;
    b.disabled = false;
    if (r) b.dataset.done = '1';
    b.textContent = r ? '새로 다시 확인하기' : '사실 확인하기';
    o.innerHTML = r ? checkResultHtml(r) : '<p class="err">' + escapeHtml(checkErrorText(e)) + '</p>';
  };
}
