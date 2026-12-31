// 나의 AI: 왼쪽은 대화 목록, 오른쪽은 대화. 답하는 동안 다른 뉴스를 보고 와도 이어집니다.

let aiRooms = null; // 대화 목록
let aiError = ''; // 오류 말
let aiMessages = []; // 연 대화의 말들
let aiWebSearch = setting('aiWeb') === '1'; // 인터넷 검색을 켰는지
let aiCanSearch = false; // 인터넷 검색을 쓸 수 있는지
let aiDraft = ''; // 쓰다 만 글
let aiRefs = []; // 지금 그리는 답의 근거 뉴스

// 답하는 중인 대화
const aiRunning = new Map();

// 나의 AI 화면의 id인지 봅니다.
const isAiId = (id) => /^ai(-[0-9a-f]{16})?$/.test(id || '');

// 연 대화의 id. 새 대화면 빈 글자, 다른 화면이면 null입니다.
const currentRoomId = () => (isAiId(currentId) ? currentId.slice(3) : null);

// 서버에 부탁하고 답을 그대로 받습니다.
const postAi = async (b) => {
  const r = await postJson('/api/ai', b);
  if (!r.ok) throw Error((await r.json().catch(() => ({}))).error || '요청을 처리하지 못했어요.');
  return r;
};

// 서버에 부탁하고 JSON으로 받습니다.
const requestAi = async (b) => (await postAi(b)).json();

// 대화 목록을 가져옵니다.
async function loadAiRooms() {
  try {
    const d = await requestAi({ op: 'list' });
    aiRooms = d.rooms;
    aiCanSearch = d.web;
    aiError = '';
  } catch (e) {
    aiError = errorText(e);
  }
  if (currentTab === 'ai') drawAiList();
  if ($('aiw')) $('aiw').hidden = !aiCanSearch;
}

// 대화 목록.
function drawAiList() {
  $('more').hidden = true;
  drawSelectBar();
  $('when').textContent =
    aiError ||
    (aiRooms
      ? '뉴스도 묻고, 무엇이든 이야기해 보세요. 대화는 100개까지 ' +
        (window.CLOUD ? '로그인한 기기에서 함께 볼 수 있어요.' : '이 PC에 보관돼요.')
      : '대화를 불러오고 있어요.');
  $('list').innerHTML =
    '<div class="anr"><button class="k" data-anew>새 대화</button><button data-aset>내 정보</button></div>' +
    (aiRooms || [])
      .map(
        (r) =>
          '<div class="r ar ' +
          (currentId === 'ai-' + r.id ? 'on' : '') +
          '" data-o="ai-' +
          r.id +
          '"><div class="x"><button>' +
          escapeHtml(r.title) +
          '</button><small>' +
          (aiRunning.has(r.id) || r.busy ? '답하는 중' : timeAgo({ time: r.at })) +
          '</small></div><button class="ed" data-an="' +
          r.id +
          '" aria-label="제목 바꾸기: ' +
          escapeHtml(r.title) +
          '">' +
          iconHtml('M4 20h4L19 9l-4-4L4 16zM13 7l4 4') +
          '</button><button class="ed" data-ad="' +
          r.id +
          '" aria-label="지우기: ' +
          escapeHtml(r.title) +
          '">' +
          iconHtml('M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13') +
          '</button></div>',
      )
      .join('');
}

// 대화 목록에서 누른 단추(새 대화, 제목 바꾸기, 지우기)를 처리합니다.
function handleAiListClick(e) {
  const b = e.target.closest('button');
  const s = b?.dataset || {};
  const r = (aiRooms || []).find((x) => x.id === (s.an || s.ad));
  const bad = (x) => {
    aiError = errorText(x);
    drawAiList();
  };
  if ('anew' in s) {
    aiDraft = '';
    goTo('ai');
    return true;
  }
  if ('aset' in s) {
    openAiInfo();
    return true;
  }
  if (s.an) {
    const t = prompt('새 제목', r.title);
    if (t?.trim()) requestAi({ op: 'name', id: r.id, title: t }).then(loadAiRooms, bad);
    return true;
  }
  if (s.ad) {
    if (confirm('"' + r.title + '" 대화를 지울까요? 되돌릴 수 없어요.'))
      requestAi({ op: 'delete', id: r.id }).then(() => {
        if (currentId === 'ai-' + r.id) autoOpen('ai');
        loadAiRooms();
      }, bad);
    return true;
  }
}

// 내 정보 창
const aiInfoDialog = document.createElement('dialog');

aiInfoDialog.id = 'aid';

aiInfoDialog.setAttribute('aria-labelledby', 'aidt');

aiInfoDialog.innerHTML =
  '<div class="qh"><h2 id="aidt">내 정보</h2><button>닫기</button></div><p>AI가 알아 두면 좋은 것이나 바라는 말투를 적어 주세요.</p><textarea maxlength="1000" aria-labelledby="aidt" placeholder="예: 경제는 처음이에요. 친구처럼 다정하고 짧게 답해 주세요."></textarea><button class="k">저장</button><p role="status"></p>';

document.body.append(aiInfoDialog);

// 내 정보 창을 엽니다.
const openAiInfo = () => {
  aiInfoDialog.querySelector('textarea').value = myRoom.about || '';
  aiInfoDialog.lastChild.textContent = '';
  aiInfoDialog.showModal();
};

aiInfoDialog.querySelector('.qh button').onclick = () => aiInfoDialog.close();

aiInfoDialog.querySelector('.k').onclick = async () => {
  try {
    await updateMyRoom({ op: 'about', about: aiInfoDialog.querySelector('textarea').value });
    aiInfoDialog.close();
  } catch {
    aiInfoDialog.lastChild.textContent = '저장하지 못했어요.';
  }
};

// 글자를 모두 안전하게 바꾼 뒤, 정해진 꾸미기와 출처 번호만 살립니다.
function inlineToHtml(s) {
  const K = [];
  const hold = (x) => '\u0001' + (K.push(x) - 1) + '\u0002';
  const lk = (u, t) =>
    hold(
      '<a href="' + escapeHtml(u) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(t) + '</a>',
    );
  s = String(s)
    .replace(/[\u0001\u0002]/g, '')
    .replace(/`([^`\n]+)`/g, (_, c) => hold('<code>' + escapeHtml(c) + '</code>'))
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+(?:\([^\s)]*\)[^\s)]*)*)\)/g, (_, t, u) => lk(u, t))
    .replace(/https?:\/\/[^\s<>)\]"'\u0001]+[^\s<>)\]"'.,!?:;\u0001]/g, (u) => lk(u, u))
    .replace(/\[(\d{1,2}(?:\s*,\s*\d{1,2})*)\]/g, (_, n) =>
      hold(
        n
          .split(',')
          .map((v) => {
            const r = aiRefs.find((x) => x.n === +v);
            return r
              ? '<button class="rf" data-ar="' +
                  escapeHtml(r.id) +
                  '" title="' +
                  escapeHtml(r.name + ': ' + r.title) +
                  '">' +
                  r.n +
                  '</button>'
              : '';
          })
          .join(''),
      ),
    );
  s = escapeHtml(s)
    .replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\w*])\*(?=[^\s*])([^*\n]+?)\*(?![\w*])/g, '$1<em>$2</em>');
  for (let n = 0; n < 3 && s.includes('\u0001'); n++) s = s.replace(/\u0001(\d+)\u0002/g, (_, i) => K[i]);
  return s;
}

// 목록 줄을 알아보는 규칙
const LIST_PATTERN = /^(\s*)([-*+]|\d{1,4}[.)])\s+(.*)$/;

// 목록을 HTML로 바꿉니다. 목록 안의 목록도 다룹니다.
function listToHtml(list) {
  const b = list[0].match(LIST_PATTERN);
  const dep = b[1].length;
  let o = '';
  let i = 0;
  while (i < list.length) {
    const S = [];
    let t = list[i++].match(LIST_PATTERN)[3];
    while (i < list.length) {
      const k = list[i].match(LIST_PATTERN);
      if (k && k[1].length <= dep) break;
      if (!k && !S.length) t += '\n' + list[i].trim();
      else S.push(list[i]);
      i++;
    }
    o +=
      '<li>' +
      inlineToHtml(t.replace(/^\[( |x)\]\s/i, (_, x) => (x === ' ' ? '☐ ' : '☑ '))).replace(/\n/g, '<br>') +
      (S.length ? listToHtml(S[0].match(LIST_PATTERN) ? S : ['- ' + S[0].trim(), ...S.slice(1)]) : '') +
      '</li>';
  }
  return /\d/.test(b[2]) ? '<ol start="' + parseInt(b[2]) + '">' + o + '</ol>' : '<ul>' + o + '</ul>';
}

// 코드, 표, 인용까지 있는 글을 HTML로 바꿉니다.
function aiMarkdownToHtml(src) {
  const list = String(src).replace(/\r/g, '').split('\n');
  const o = [];
  const tb = (l, n) =>
    l.includes('|') && (n || '').includes('|') && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(n);
  const hr = /^\s*([-*_])(\s*\1){2,}\s*$/;
  const sp = (l, n) =>
    /^\s*(```|~~~|>)/.test(l) || /^#{1,6}\s/.test(l) || LIST_PATTERN.test(l) || hr.test(l) || tb(l, n);
  let i = 0;
  while (i < list.length) {
    const l = list[i];
    let m;
    if (!l.trim()) {
      i++;
      continue;
    }
    if ((m = l.match(/^\s*(```+|~~~+)\s*([\w+#.-]*)/))) {
      const c = [];
      i++;
      while (i < list.length && !list[i].trim().startsWith(m[1])) c.push(list[i++]);
      i++;
      o.push(
        '<div class="acd"><div><span>' +
          escapeHtml(m[2] || '코드') +
          '</span><button data-acc>복사</button></div><pre tabindex="0"><code>' +
          escapeHtml(c.join('\n')) +
          '</code></pre></div>',
      );
      continue;
    }
    if (hr.test(l)) {
      o.push('<hr>');
      i++;
      continue;
    }
    if ((m = l.match(/^(#{1,6})\s+(.*?)\s*#*$/))) {
      const n = Math.min(4, m[1].length + 1);
      o.push('<h' + n + '>' + inlineToHtml(m[2]) + '</h' + n + '>');
      i++;
      continue;
    }
    if (/^\s*>/.test(l)) {
      const c = [];
      while (i < list.length && /^\s*>/.test(list[i])) c.push(list[i++].replace(/^\s*>\s?/, ''));
      o.push('<blockquote>' + aiMarkdownToHtml(c.join('\n')) + '</blockquote>');
      continue;
    }
    if (LIST_PATTERN.test(l)) {
      const c = [];
      const num = /^\s*\d/.test(l);
      while (
        i < list.length &&
        (LIST_PATTERN.test(list[i]) ||
          (/^\s+\S/.test(list[i]) && !/^\s*(```|~~~)/.test(list[i])) ||
          (!list[i].trim() && LIST_PATTERN.test(list[i + 1] || '') && /^\s*\d/.test(list[i + 1]) === num))
      ) {
        if (list[i].trim()) c.push(list[i]);
        i++;
      }
      const d = c[0].match(LIST_PATTERN)[1].length;
      o.push(
        listToHtml(
          c.map((x) =>
            LIST_PATTERN.test(x) && x.match(LIST_PATTERN)[1].length < d ? ' '.repeat(d) + x.trim() : x,
          ),
        ),
      );
      continue;
    }
    if (tb(l, list[i + 1])) {
      const ce = (x) =>
        x
          .trim()
          .replace(/^\||\|$/g, '')
          .split(/(?<!\\)\|/)
          .map((c) => inlineToHtml(c.trim().replace(/\\\|/g, '|')));
      const H = ce(l);
      const R = [];
      i += 2;
      while (i < list.length && list[i].includes('|')) R.push(ce(list[i++]));
      o.push(
        '<div class="atb"><table><thead><tr>' +
          H.map((c) => '<th>' + c + '</th>').join('') +
          '</tr></thead><tbody>' +
          R.map((r) => '<tr>' + H.map((_, k) => '<td>' + (r[k] ?? '') + '</td>').join('') + '</tr>').join(
            '',
          ) +
          '</tbody></table></div>',
      );
      continue;
    }
    const c = [l];
    i++;
    while (i < list.length && list[i].trim() && !sp(list[i], list[i + 1])) c.push(list[i++]);
    o.push('<p>' + inlineToHtml(c.join('\n')).replace(/\n/g, '<br>') + '</p>');
  }
  return o.join('');
}

// 위아래로 움직이는 영역.
const aiScrollBox = () => (isWide() ? $('right') : document.scrollingElement);

// 거의 맨 아래를 보고 있는지 봅니다.
const isNearBottom = () => {
  const b = aiScrollBox();
  return b.scrollHeight - b.scrollTop - b.clientHeight < 100;
};

// 맨 아래로 내립니다.
const scrollToBottom = () => {
  aiScrollBox().scrollTop = 1e9;
};

// 말 하나.
const messageHtml = (m, last) => {
  if (m.who === 'me') return '<div class="mu">' + escapeHtml(m.text) + '</div>';
  aiRefs = m.refs || [];
  return (
    '<div class="aa"><div class="am">' +
    aiMarkdownToHtml(m.text) +
    '</div>' +
    (m.cut ? '<p class="as">여기서 멈췄어요.</p>' : '') +
    (aiRefs.length
      ? '<div class="src">' +
        aiRefs
          .map((r) =>
            knownNews.has(r.id)
              ? '<button data-ar="' +
                escapeHtml(r.id) +
                '">' +
                r.n +
                '. ' +
                escapeHtml(r.name) +
                ': ' +
                escapeHtml(r.title) +
                '</button>'
              : '<a href="' +
                escapeHtml(/^https:/.test(r.url) ? r.url : '#') +
                '" target="_blank" rel="noopener noreferrer">' +
                r.n +
                '. ' +
                escapeHtml(r.name) +
                ': ' +
                escapeHtml(r.title) +
                '</a>',
          )
          .join('') +
        '</div>'
      : '') +
    '<div class="ab">' +
    (m.text ? '<button data-ac="' + aiMessages.indexOf(m) + '">복사</button>' : '') +
    (last ? '<button data-aa>다시 답하기</button>' : '') +
    '</div></div>'
  );
};

// 대화 전체를 그립니다.
function drawAiMessages() {
  const b = $('aim');
  if (!b) return;
  const S = aiRunning.get(currentRoomId());
  const n = aiMessages.length;
  b.innerHTML =
    !n && !S
      ? '<h1>무엇이든 물어보세요</h1><p class="hi">모아 둔 뉴스를 읽고 답하고, 글쓰기나 계획도 도와드려요.</p>' +
        [
          '오늘 꼭 알아야 할 뉴스 3가지 알려 줘',
          '오늘 경제 뉴스를 초보자도 알기 쉽게 설명해 줘',
          '오늘 뉴스로 재미있는 퀴즈를 내 줘',
          '정중하게 부탁하는 문자를 써 줘',
        ]
          .map((t) => '<button class="sg" data-ah>' + t + '</button>')
          .join('')
      : aiMessages.map((m, i) => messageHtml(m, !S && i === n - 1)).join('') +
        (S
          ? '<div class="aa" id="ail"><div class="am"></div><p class="as" role="status"></p></div>'
          : n && aiMessages[n - 1].who === 'me'
            ? '<div class="ab"><button data-aa>다시 답하기</button></div>'
            : '');
  if (S) paintAiAnswer();
  $('aigo').textContent = S ? '멈추기' : '보내기';
  $('rdp').hidden = !n;
}

let aiPaintTimer = 0; // 다음에 그리기로 예약한 번호

// 글자가 빨리 와도 화면은 한 번에 모아 그립니다.
const scheduleAiPaint = () => {
  aiPaintTimer ||= requestAnimationFrame(() => {
    aiPaintTimer = 0;
    paintAiAnswer();
  });
};

// 오고 있는 답을 그립니다.
function paintAiAnswer() {
  const S = aiRunning.get(currentRoomId());
  const b = $('ail');
  if (!S || !b) return;
  const n = isNearBottom();
  const s = b.lastChild;
  aiRefs = S.refs;
  b.firstChild.innerHTML = aiMarkdownToHtml(S.text);
  s.hidden = !!S.text && S.q === null;
  s.textContent =
    S.q !== null
      ? '인터넷에서 찾는 중' + (S.q ? ': ' + S.q : '')
      : S.refs.length
        ? '뉴스를 읽고 생각하는 중'
        : '생각하는 중';
  if (n) scrollToBottom();
}

// 대화를 엽니다.
async function openAiRoom(id) {
  const k = id.slice(3);
  aiMessages = [];
  $('page').innerHTML =
    '<div id="aim"></div><form id="aif"><p id="aie" class="err" role="status"></p><div class="aib"><textarea id="aiq" rows="1" placeholder="나의 AI에게 말하기" aria-label="나의 AI에게 말하기"></textarea><div class="air"><button type="button" id="aiw" aria-pressed="' +
    aiWebSearch +
    '">인터넷 검색</button><select id="aimo" aria-label="답하는 방식"><option value="fast">빠르게</option><option value="normal">보통</option>' +
    (aiCanSearch ? '<option value="deep">꼼꼼하게</option>' : '') +
    '</select><button class="k" id="aigo">보내기</button></div></div><small>AI는 틀릴 수 있어요. 중요한 내용은 원문에서 확인하세요.</small></form>';
  const Q = $('aiq');
  const grow = () => {
    aiDraft = Q.value;
    Q.style.height = '';
    Q.style.height = Math.min(200, Q.scrollHeight) + 'px';
  };
  $('aiw').hidden = !aiCanSearch;
  $('aimo').value = setting('aiMode') || 'normal';
  if (!$('aimo').value) $('aimo').value = 'normal';
  $('aimo').onchange = (e) => setting('aiMode', e.target.value);
  $('aiw').onclick = () => {
    aiWebSearch = !aiWebSearch;
    setting('aiWeb', aiWebSearch ? '1' : '0');
    $('aiw').setAttribute('aria-pressed', aiWebSearch);
  };
  Q.value = aiDraft;
  grow();
  Q.oninput = grow;
  const sub = () => {
    const S = aiRunning.get(k);
    if (S) return stopAi(currentRoomId(), S);
    const t = Q.value.trim();
    if (!t) return;
    Q.value = '';
    grow();
    sendAi({}, t);
  };
  $('aif').onsubmit = (e) => {
    e.preventDefault();
    const S = aiRunning.get(currentRoomId());
    if (S) return stopAi(currentRoomId(), S);
    sub();
  };
  Q.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      if (!aiRunning.has(currentRoomId())) sub();
    }
  };
  if (!k) {
    drawAiMessages();
    if (isWide()) Q.focus({ preventScroll: true });
    return;
  }
  $('aim').innerHTML = '<p class="as">대화를 불러오고 있어요.</p>';
  const el = $('aim');
  try {
    const d = await requestAi({ op: 'get', id: k });
    if ($('aim') !== el) return;
    aiMessages = d.list;
    if (d.busy && !aiRunning.has(k)) waitForAiAnswer(k);
    drawAiMessages();
    scrollToBottom();
    if (isWide()) Q.focus({ preventScroll: true });
  } catch (e) {
    if ($('aim') === el) {
      el.innerHTML = '';
      $('aie').textContent = errorText(e);
    }
  }
}

// 서버에 저장된 대화로 다시 맞춥니다.
async function refreshAiRoom(k, err) {
  const d = await requestAi({ op: 'get', id: k }).catch(() => null);
  if (currentRoomId() === k) {
    const n = isNearBottom();
    if (d) aiMessages = d.list;
    drawAiMessages();
    $('aie').textContent = err || '';
    if (n) scrollToBottom();
  }
  loadAiRooms();
}

// 새로고침했거나 다른 기기에서 답하는 중이면, 끝날 때까지 기다렸다가 보여 줍니다.
async function waitForAiAnswer(k) {
  const S = { text: '', q: null, refs: [] };
  aiRunning.set(k, S);
  for (;;) {
    await new Promise((ok) => setTimeout(ok, 2500));
    if (aiRunning.get(k) !== S) return;
    const d = await requestAi({ op: 'get', id: k }).catch((e) => (/찾지/.test(e.message) ? {} : null));
    if (d && !d.busy) {
      aiRunning.delete(k);
      return refreshAiRoom(k);
    }
  }
}

// 답을 멈춥니다.
async function stopAi(k, S) {
  if (!k || S.stop) return;
  S.stop = true;
  try {
    await requestAi({ op: 'stop', id: k, text: S.text });
    if (aiRunning.get(k) === S) aiRunning.delete(k);
    refreshAiRoom(k);
  } catch (e) {
    S.stop = false;
    if (currentRoomId() === k) $('aie').textContent = errorText(e);
  }
}

// 말을 보내고 답을 받습니다.
async function sendAi(b, text) {
  let k = currentRoomId();
  let err = '';
  if (k === null || aiRunning.has(k)) return;
  if (reader?.mode === 'page') stopReading();
  const S = { text: '', q: null, refs: [] };
  const old = aiMessages.slice();
  $('aie').textContent = '';
  if (b.again) {
    if (aiMessages.at(-1)?.who === 'ai') aiMessages.pop();
  } else aiMessages.push({ who: 'me', text });
  aiRunning.set(k, S);
  drawAiMessages();
  scrollToBottom();
  try {
    const r = await postAi({
      op: 'send',
      id: k || undefined,
      text,
      web: aiWebSearch,
      mode: $('aimo').value,
      ...b,
    });
    const R = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = '';
    for (;;) {
      const { value, done } = await R.read();
      if (done) break;
      buf += value;
      const list = buf.split('\n');
      buf = list.pop();
      for (const l of list) {
        const o = JSON.parse(l);
        if (o.room && !k) {
          aiRunning.delete('');
          k = o.room.id;
          aiRunning.set(k, S);
          if (currentId === 'ai') {
            currentId = 'ai-' + k;
            history.replaceState(null, '', '#' + currentId);
          }
          loadAiRooms();
        }
        if (o.refs) S.refs = o.refs;
        if (o.t) {
          S.text += o.t;
          S.q = null;
        }
        if ('q' in o) S.q = o.q;
        if (o.error) err = o.error;
      }
      if (currentRoomId() === k) scheduleAiPaint();
    }
  } catch (e) {
    err = errorText(e);
    if (!S.text && currentRoomId() === k) {
      aiMessages = old;
      if (text && !$('aiq').value) {
        $('aiq').value = aiDraft = text;
      }
    }
  }
  if (S.stop) return;
  if (aiRunning.get(k) === S) aiRunning.delete(k);
  if (k) refreshAiRoom(k, err);
  else if (currentRoomId() === '') {
    drawAiMessages();
    $('aie').textContent = err;
  }
}

// 글을 복사합니다.
const copyText = async (t, b) => {
  try {
    await navigator.clipboard.writeText(t);
    b.textContent = '복사했어요';
  } catch {
    b.textContent = '복사하지 못했어요';
  }
  setTimeout(() => {
    b.textContent = '복사';
  }, 1500);
};

// 대화 화면에서 누른 단추를 처리합니다.
function handleAiPageClick(e) {
  const b = e.target.closest('button');
  const s = b?.dataset;
  if (!s) return false;
  if (s.ar) {
    const r = [
      ...aiMessages.flatMap((m) => m.refs || []),
      ...(aiRunning.get(currentRoomId())?.refs || []),
    ].find((x) => x.id === s.ar);
    if (knownNews.has(s.ar)) goTo(s.ar);
    else if (r && /^https:/.test(r.url)) window.open(r.url, '_blank', 'noopener');
    return true;
  }
  if ('ah' in s) {
    sendAi({}, b.textContent);
    return true;
  }
  if ('aa' in s) {
    sendAi({ again: true }, '');
    return true;
  }
  if (s.ac) {
    copyText(aiMessages[s.ac].text, b);
    return true;
  }
  if ('acc' in s) {
    copyText(b.closest('.acd').querySelector('code').textContent, b);
    return true;
  }
  return false;
}
