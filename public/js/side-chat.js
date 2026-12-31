// 나만의 AI: 오른쪽 아래 "AI에게 묻기"로 여는 작은 대화창.

let chatControl = null; // 받고 있는 답을 멈추는 손잡이

// 지금 보고 있는 것을 AI에게 알려 줄 자료로 바꿉니다.
const currentContext = () => {
  const mk = markets.find((m) => m.id === currentId);
  const im = impactData.list.find((v) => v.id === currentId);
  if (mk && marketNews[currentId]?.length)
    return { ids: marketNews[currentId].slice(0, 4).map((x) => x.id), name: mk.name + ' 관련 뉴스' };
  const lg = isLiveId(currentId) && liveIssues.get(currentId);
  if (lg)
    return {
      ids: sortByOutlet([...lg.items])
        .slice(0, 4)
        .map((x) => x.id),
      name: liveIssueName(lg),
    };
  const kc = findTrend(currentId);
  if (kc) {
    const list = trendNewsCache.get(currentId)?.d || kc.news;
    if (list.length) return { ids: list.slice(0, 4).map((x) => x.id), name: kc.q };
  }
  const sh = isShortsId(currentId) && findShorts(currentId);
  if (sh) return { ids: sh.items.slice(0, 4).map((x) => x.id), name: sh.hook };
  const wp =
    isPlaceId(currentId) &&
    world &&
    (placeNewsCache.get(currentId + mapNewsLang)?.d.length
      ? placeNewsCache.get(currentId + mapNewsLang).d
      : placeNewsCache.get(currentId + 'en')?.d);
  if (wp?.length) return { ids: wp.slice(0, 4).map((x) => x.id), name: world.by.get(currentId).n + ' 뉴스' };
  if (im) return { ids: im.items.slice(0, 4).map((x) => x.id), name: im.title };
  const rp = reportCache.get(currentId);
  if (rp) return { ids: rp.refs.slice(0, 4).map((x) => x.id), name: reportName(rp) + '의 주요 뉴스' };
  const g = findIssue(currentId);
  if (g)
    return {
      ids: sortByOutlet(g.items)
        .slice(0, 4)
        .map((x) => x.id),
      name: g.title,
    };
  if (currentId === 'many' && selectedNews.size)
    return { ids: [...selectedNews.keys()].slice(0, 4), name: '고른 뉴스 ' + selectedNews.size + '개' };
  const x = knownNews.get(currentId);
  return x ? { ids: [x.id], name: titleOf(x) } : null;
};

// "지금 보는 것도 참고" 칸을 그립니다.
function drawContext() {
  const c = currentContext();
  $('cctx').hidden = !c;
  if (c) $('cname').textContent = '지금 보는 것도 참고: ' + c.name;
}

// 대화 내용을 그립니다.
function drawChat() {
  if (chatControl) return;
  $('msgs').innerHTML =
    (myRoom.chat || [])
      .map((m) =>
        m.role === 'user'
          ? '<div class="mu">' + escapeHtml(m.text) + '</div>'
          : '<div class="ma">' + answerHtml(m.text, m.refs || []) + '</div>',
      )
      .join('') ||
    '<p class="hi">모아 둔 뉴스와 나의 공부방을 보고 답해 드려요. 이렇게 물어보세요.</p>' +
      [
        currentContext() && '지금 보는 내용을 쉽게 설명해 줘',
        '오늘 꼭 알아야 할 뉴스 3가지 알려 줘',
        '금리가 오르면 내 생활은 어떻게 달라져?',
        myRoom.saved.length && '내 공부방 내용으로 퀴즈 내 줘',
      ]
        .filter(Boolean)
        .map((t) => '<button class="sg">' + t + '</button>')
        .join('');
  $('msgs').scrollTop = 1e9;
}

// 대화창을 열거나 닫습니다.
function openChat(on) {
  $('chat').hidden = !on;
  $('askb').hidden = on;
  $('askb').setAttribute('aria-expanded', on);
  if (on) {
    drawContext();
    drawChat();
    if ($('abt') !== document.activeElement) $('abt').value = myRoom.about || '';
    $('cq').focus();
  } else $('askb').focus();
}

// 질문을 보내고 답을 받습니다.
async function sendChat(q) {
  q = q.trim();
  if (!q || chatControl) return;
  const c = (chatControl = new AbortController());
  const box = $('msgs');
  const x = $('cuse').checked ? currentContext() : null;
  if (!(myRoom.chat || []).length) box.innerHTML = '';
  box.insertAdjacentHTML(
    'beforeend',
    '<div class="mu">' + escapeHtml(q) + '</div><div class="ma">생각하고 있어요.</div>',
  );
  const a = box.lastElementChild;
  box.scrollTop = 1e9;
  $('cq').value = '';
  $('cq').style.height = '';
  $('cgo').textContent = '멈추기';
  let t = '';
  let refs = [];
  let ok = false;
  try {
    const r = await postJson('/api/chat', { q, ids: x?.ids }, c.signal);
    if (!r.ok) throw Error((await r.json()).error);
    refs = JSON.parse(r.headers.get('x-refs') || '[]');
    const rd = r.body.pipeThrough(new TextDecoderStream()).getReader();
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      t += value;
      const low = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
      a.innerHTML = linkReferences(markdownToHtml(t), refs);
      if (low) box.scrollTop = 1e9;
    }
    a.innerHTML = answerHtml(t, refs);
    ok = !t.includes('[중단됨]');
  } catch (e) {
    a.innerHTML =
      linkReferences(markdownToHtml(t), refs) +
      (c.signal.aborted
        ? '<p>멈췄어요.</p>'
        : '<p class="err">' +
          escapeHtml(e.message === 'Failed to fetch' ? '서버에 연결하지 못했어요.' : e.message) +
          '</p>');
    if (!$('cq').value) $('cq').value = q;
  } finally {
    chatControl = null;
    $('cgo').textContent = '보내기';
    if (ok) loadMyRoom().catch(() => {});
  }
}

$('askb').onclick = () => openChat(true);

$('cx').onclick = () => openChat(false);

$('chat').onkeydown = (e) => {
  if (e.key === 'Escape') openChat(false);
};

$('cf').onsubmit = (e) => {
  e.preventDefault();
  if (chatControl) chatControl.abort();
  else sendChat($('cq').value);
};

$('cq').onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !chatControl) {
    e.preventDefault();
    sendChat($('cq').value);
  }
};

$('cq').oninput = (e) => {
  e.target.style.height = '';
  e.target.style.height = e.target.scrollHeight + 'px';
};

$('msgs').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.o) {
    goTo(b.dataset.o);
    if (innerWidth < 900) openChat(false);
  } else sendChat(b.textContent);
};

$('cnew').onclick = async () => {
  if (chatControl || !(myRoom.chat || []).length || !confirm('지금까지 나눈 대화를 지우고 새로 시작할까요?'))
    return;
  try {
    await updateMyRoom({ op: 'clearChat' });
    drawChat();
  } catch {}
};

$('cset').onclick = () => {
  $('about').hidden = !$('about').hidden;
  $('abst').textContent = '';
};

$('absave').onclick = async () => {
  try {
    await updateMyRoom({ op: 'about', about: $('abt').value });
    $('abst').textContent = '저장했어요. 다음 답부터 반영돼요.';
  } catch {
    $('abst').textContent = '저장하지 못했어요.';
  }
};
