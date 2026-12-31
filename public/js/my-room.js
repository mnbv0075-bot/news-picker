// 나의 공부방: 저장한 뉴스, 최근 본 뉴스, 메모.

// 공부방 목록.
function drawMyRoom() {
  $('more').hidden = true;
  drawSelectBar();
  const S = myRoomTab === 'saved';
  const list = S ? myRoom.saved : myRoom.seen;
  $('when').textContent = S
    ? '저장한 뉴스와 영상 ' +
      list.length +
      '개예요. ' +
      (window.CLOUD ? '로그인한 기기에서 함께 볼 수 있어요.' : '이 PC에 보관돼요.')
    : '최근에 열어 본 ' + list.length + '개예요. 100개까지 남아요.';
  $('list').innerHTML =
    list
      .map(
        (r) =>
          newsRowHtml(r.item, 1) +
          (r.note
            ? '<p class="memo">' +
              escapeHtml(r.note.slice(0, 120)) +
              (r.note.length > 120 ? '…' : '') +
              '</p>'
            : ''),
      )
      .join('') +
      (!S && list.length
        ? '<button id="clrSeen" style="margin:12px 14px">최근 본 기록 지우기</button>'
        : '') ||
    '<p class="hd">' +
      (S
        ? '아직 저장한 것이 없어요. 뉴스를 열고 공부방에 저장을 눌러 보세요.'
        : '아직 열어 본 뉴스가 없어요.') +
      '</p>';
  removeBrokenImages($('list'));
  translateTitles(list.map((r) => r.item));
}

// 서버에서 공부방 내용을 가져옵니다.
async function loadMyRoom() {
  const r = await fetch('/api/my');
  if (!r.ok) throw Error('공부방을 불러오지 못했어요.');
  const d = await r.json();
  for (const k of ['saved', 'seen']) for (const x of d[k]) x.item = rememberNews([x.item])[0];
  myRoom = d;
  if (currentTab === 'my') drawMyRoom();
}

// 저장한 뉴스면 그 기록을 찾습니다.
const findSaved = (id) => myRoom.saved.find((r) => r.item.id === id);

let firstLoadDone = false; // 서버판에서는 저장 횟수를 아끼려고 본 기록을 모았다가 화면을 떠날 때 한 번에 보냅니다.
let seenQueue = []; // 아직 서버에 보내지 않은 본 기록

// 모아 둔 본 기록을 보냅니다.
const sendSeenQueue = () => {
  if (!seenQueue.length) return;
  const list = seenQueue;
  seenQueue = [];
  fetch('/api/my', {
    method: 'POST',
    keepalive: true,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ op: 'seenAll', list }),
  }).catch(() => {
    seenQueue = [...list, ...seenQueue];
  });
};

if (window.CLOUD) {
  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') sendSeenQueue();
  });
  addEventListener('pagehide', sendSeenQueue);
}

// 저장, 삭제, 메모 같은 공부방 작업을 서버에 부탁합니다.
async function updateMyRoom(b) {
  if (window.CLOUD && b.op === 'seen') {
    const x = knownNews.get(b.id);
    seenQueue = [...seenQueue.filter((s) => s.id !== b.id), { id: b.id, at: Date.now() }];
    if (x) {
      myRoom.seen = [{ at: Date.now(), item: x }, ...myRoom.seen.filter((r) => r.item.id !== b.id)].slice(
        0,
        100,
      );
      if (currentTab === 'my') drawMyRoom();
    }
    return;
  }
  if (b.op === 'clearSeen') seenQueue = [];
  const r = await postJson('/api/my', b);
  if (!r.ok) throw Error((await r.json()).error);
  await loadMyRoom();
}

// 저장 단추와 메모 칸의 모양을 맞춥니다.
function drawSaveButton(x) {
  const r = findSaved(x.id);
  $('save').innerHTML = iconHtml(MENU_ICONS.my, r ? 'full' : '') + (r ? '공부방에 저장됨' : '공부방에 저장');
  const nb = document.querySelector('[data-t=my]');
  if (nb)
    nb.innerHTML =
      iconHtml(MENU_ICONS.my) +
      '나의 공부방' +
      (myRoom.saved.length ? '<b>' + myRoom.saved.length + '</b>' : '');
  $('save').setAttribute('aria-pressed', !!r);
  $('memo').hidden = !r;
}

// 저장하거나 저장을 취소합니다.
async function toggleSave(x) {
  const r = findSaved(x.id);
  if (
    r &&
    (r.note || Object.keys(r.texts).length) &&
    !confirm('저장한 메모와 요약도 함께 지워집니다. 공부방에서 뺄까요?')
  )
    return;
  $('save').disabled = true;
  $('smsg').textContent = '';
  try {
    await updateMyRoom(r ? { op: 'remove', id: x.id } : { op: 'save', id: x.id, texts: aiTexts[x.id] });
    if (r && currentId === x.id) $('note').value = '';
  } catch (e) {
    $('smsg').textContent =
      '저장하지 못했어요. ' + (e.message === 'Failed to fetch' ? '서버가 꺼져 있어요.' : e.message);
  }
  if (currentId === x.id) {
    $('save').disabled = false;
    drawSaveButton(x);
  }
}

// AI가 쓴 글을 기억하고, 저장한 뉴스면 공부방에도 남깁니다.
const keepAiText = (id, k) => (t) => {
  if (t.includes('[중단됨]')) return;
  (aiTexts[id] ??= {})[k] = t;
  if (findSaved(id)) updateMyRoom({ op: 'text', id, texts: { [k]: t } }).catch(() => {});
};
