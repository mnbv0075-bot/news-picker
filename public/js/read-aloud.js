// 읽어 주기: 보이는 목록이나 연 글을 기기의 목소리로 차례로 읽습니다. 다 읽으면 '더 보기'까지 이어서 읽습니다.

let reader = null; // 지금 읽고 있는 상태(읽지 않으면 null)
let readSpeed = +setting('rdSpeed') || 1; // 읽는 속도

// 스피커 그림(SVG 경로)
const SPEAKER_ICON = 'M4 9h4l5-4v14l-5-4H4zM16 9q2 3 0 6M18.500 6.500q4 5.500 0 11';

// 아래쪽 읽어 주기 막대
const readerBar = document.createElement('div');

readerBar.id = 'rdb';

readerBar.hidden = true;

readerBar.setAttribute('role', 'region');

readerBar.setAttribute('aria-label', '읽어 주기');

readerBar.innerHTML =
  '<p></p><button data-r="-1">이전</button><button data-r="p">멈춤</button><button data-r="1">다음</button><button data-r="s" aria-label="읽는 속도"></button><button data-r="x">끄기</button>';

document.body.append(readerBar);

// 주소와 기호처럼 소리 내어 읽지 않을 것을 뺍니다.
const cleanForSpeech = (t) =>
  t
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, ' ')
    .replace(/[\[\]<>【】■▶▲△▼◆●★☆※|]/g, ' ')
    .replace(/[·ㆍ]/g, ', ')
    .replace(/…|\.{2,}/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();

// 긴 문장은 중간에 소리가 끊기는 브라우저가 있어 짧게 나눕니다.
const splitForSpeech = (t) => {
  const o = [];
  for (let s of cleanForSpeech(t).split(/(?<=[.!?。])\s+/)) {
    while (s.length > 115) {
      let i = s.lastIndexOf(' ', 115);
      if (i < 40) i = 115;
      o.push(s.slice(0, i));
      s = s.slice(i).trim();
    }
    if (/[\p{L}\p{N}]/u.test(s)) o.push(s);
  }
  return o;
};

// 글이 어느 언어인지 알아냅니다.
const detectLanguage = (t) =>
  /[가-힣]/.test(t)
    ? 'ko'
    : /[ぁ-んァ-ヴ]/.test(t)
      ? 'ja'
      : /[一-龥]/.test(t)
        ? 'zh'
        : /[a-z]{3}/i.test(t)
          ? 'en'
          : 'ko';

// 언어에 맞는 목소리를 고릅니다.
const voiceFor = (l) =>
  l === 'ko'
    ? koreanVoice()
    : speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(l)) || koreanVoice();

// 소개글이 길면 문장이 끝나는 곳에서 자릅니다.
const shortDescription = (x) => {
  const t = x ? (x.region === 'kr' ? x.desc : autoTranslate && x.kod) || '' : '';
  if (t.length <= 170) return t;
  const c = t.slice(0, 170);
  const i = Math.max(c.lastIndexOf('. '), c.lastIndexOf('다.'));
  return i > 50 ? c.slice(0, i + 2) : c.slice(0, c.lastIndexOf(' '));
};

// 제목 뒤에 이어 읽을 내용.
const extraSpeech = (k) => {
  const lg = isLiveId(k) && liveIssues.get(k);
  if (lg) return shortDescription(lg.top) || shortDescription(lg.items.find((x) => shortDescription(x)));
  const g = findIssue(k);
  const s = isShortsId(k) && findShorts(k);
  const m = impactData.list.find((v) => v.id === k);
  if (g)
    return (
      shortDescription(coverNews(g)) || shortDescription(g.items.find((x) => x.region === 'kr' && x.desc))
    );
  if (s) return s.scenes.at(-1).say;
  if (m) return m.news;
  return shortDescription(knownNews.get(k));
};

// 목록에서 읽을 것을 모읍니다.
function readableRows() {
  if (currentTab === 'cd' && cardTab === 'deck')
    return makeDeck()
      .slice(0, 30)
      .map((c) => ({ k: c.id, title: c.title, text: c.title + '. ' + c.by + '. ' + c.text }));
  return [...$('list').querySelectorAll('.r')].map((e) => {
    const k = e.dataset.o || e.dataset.k;
    const title = e.querySelector('.x button').textContent;
    const sub = [...e.querySelectorAll('small')]
      .map((s) =>
        [...s.childNodes]
          .filter((n) => n.nodeName !== 'EM')
          .map((n) => n.textContent)
          .join(' '),
      )
      .join('. ');
    const fv = e.querySelector('.fv')?.textContent || '';
    return {
      k,
      title,
      text: [title, fv, sub, extraSpeech(k)]
        .filter(Boolean)
        .map((t) => (/[.!?]$/.test(t) ? t : t + '.'))
        .join(' '),
    };
  });
}

// 연 글에서 읽을 문단을 모읍니다.
function readableBlocks() {
  const all =
    findIssue(currentId) ||
    isTrendId(currentId) ||
    isLiveId(currentId) ||
    currentId === 'many' ||
    isPlaceId(currentId) ||
    markets.some((m) => m.id === currentId);
  const no =
    'button,select,textarea,input,label,iframe,svg,a:not(.fe),.tvn,.org,.sv,.do,.src,.fg,.n,.wd,#wmh,#memo,[hidden],details:not([open])' +
    (all ? '' : ',.rel');
  const M = new Map();
  const W = document.createTreeWalker($('page'), NodeFilter.SHOW_TEXT);
  while (W.nextNode()) {
    const p = W.currentNode.parentElement;
    const r = p.closest('.r[data-o]');
    if (!W.currentNode.data.trim() || (r ? !all || p.closest('.p,em') : p.closest(no))) continue;
    const b = r || p.closest('h1,h2,h3,p,li,.b1,.tag,.fe,.desc,.tm') || p;
    if (!b.checkVisibility()) continue;
    const s = M.get(b) || [];
    s.push(W.currentNode.data.trim());
    M.set(b, s);
  }
  return [...M].map(([el, s]) => ({
    el,
    title: s.join(' '),
    text: s.join(el.matches('.r,.b1,.fe') ? '. ' : ' '),
  }));
}

// 읽는 곳을 표시하고 화면에 보이게 옮깁니다.
const highlightReading = (el) => {
  for (const e of document.querySelectorAll('.rdn')) e.classList.remove('rdn');
  if (!el) return;
  el.classList.add('rdn');
  const b = el.getBoundingClientRect();
  const lo = innerHeight - (isWide() ? 130 : 190);
  if (b.top < 90 || b.bottom > lo)
    el.scrollIntoView({
      block: 'center',
      behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
    });
};

// 읽어 주기 단추와 막대를 그립니다.
function drawReader(msg) {
  const list = reader?.mode === 'list';
  const P = reader?.mode === 'page';
  readerBar.hidden = !reader;
  document.body.classList.toggle('rding', !!reader);
  $('rdl').innerHTML = iconHtml(SPEAKER_ICON) + (list ? '그만 읽기' : '목록 읽어 주기');
  $('rdp').innerHTML = iconHtml(SPEAKER_ICON) + (P ? '그만 읽기' : '읽어 주기');
  if (!reader) return;
  const item = reader.L[reader.i];
  readerBar.firstChild.innerHTML =
    '<small>' +
    escapeHtml(msg || (reader.off ? '멈췄어요' : list ? '목록 읽는 중' : '글 읽는 중')) +
    ' ' +
    (reader.i + 1) +
    ' / ' +
    reader.L.length +
    '</small>' +
    escapeHtml(item?.title || '');
  readerBar.querySelector('[data-r=p]').textContent = reader.off ? '계속' : '멈춤';
  readerBar.querySelector('[data-r=s]').textContent = readSpeed + '배';
}

// 읽기를 끝냅니다.
function stopReading() {
  if (!reader) return;
  clearTimeout(reader.tm);
  reader = null;
  stopVoice();
  highlightReading();
  drawReader();
}

// 읽기를 시작합니다. 이미 읽고 있으면 멈춥니다.
function startReading(mode) {
  const old = reader?.mode;
  stopReading();
  if (old === mode) return;
  const tell1 = (t) => {
    const b = $(mode === 'list' ? 'rdl' : 'rdp');
    b.textContent = t;
    setTimeout(() => {
      if (!reader) drawReader();
    }, 3500);
  };
  if (!window.speechSynthesis || !koreanVoice()) {
    if (window.CLOUD) return tell1('이 기기에는 한국어 목소리가 없어요');
    useServerVoice = true;
  }
  const list = mode === 'list' ? readableRows() : readableBlocks();
  if (!list.length) return tell1('아직 읽을 내용이 없어요');
  player?.pause(true);
  reader = {
    mode,
    id: currentId,
    L: list,
    i: 0,
    c: 0,
    off: false,
    n: 0,
    fixed: currentTab === 'cd' && cardTab === 'deck',
  };
  readItem(0);
}

// 몇 번째 것을 읽습니다.
function readItem(i) {
  const R = reader;
  if (!R) return;
  R.n++;
  clearTimeout(R.tm);
  stopVoice();
  // 읽는 동안 목록이 새로 바뀔 수 있어, 읽던 항목을 기준으로 다시 찾습니다.
  if (R.mode === 'list' && !R.fixed) {
    const d = i - R.i;
    const k = R.L[R.i]?.k;
    R.L = readableRows();
    const j = R.L.findIndex((x) => x.k === k);
    i = (j < 0 ? R.i : j) + d;
    if (i >= R.L.length && !$('more').hidden) {
      $('more').click();
      R.L = readableRows();
    }
  }
  i = Math.max(0, i);
  if (i >= R.L.length) return stopReading();
  R.i = i;
  R.c = 0;
  const item = R.L[i];
  R.parts = splitForSpeech(item.text);
  drawReader();
  highlightReading(
    item.el || [...$('list').querySelectorAll('.r')].find((e) => (e.dataset.o || e.dataset.k) === item.k),
  );
  if (!R.off) readSentence();
}

// 서버 목소리를 12문장씩 묶어 받습니다.
const serverVoiceFor = (P, i) =>
  loadVoice(
    P.slice(i - (i % 12), i - (i % 12) + 12).map((say) => ({ who: 'b', say })),
    true,
  );

// 서버 목소리로 읽고, 다음 것을 미리 받아 둡니다.
async function readWithServerVoice(R, n) {
  const ok = () => reader === R && R.n === n;
  const stop = () => {
    if (!ok()) return;
    R.off = true;
    R.n++;
    stopVoice();
    drawReader('목소리를 만들지 못했어요. 계속을 눌러 주세요.');
  };
  let a;
  try {
    a = (await serverVoiceFor(R.parts, R.c))[R.c % 12];
  } catch {}
  if (!ok()) return;
  if (!a) return stop();
  playVoice(
    a,
    readSpeed,
    () => {
      if (ok()) {
        R.c++;
        readSentence();
      }
    },
    stop,
  );
  const N = R.L[R.i + 1];
  if (R.c % 12 === 11 && R.parts[R.c + 1]) serverVoiceFor(R.parts, R.c + 1).catch(() => {});
  else if (N) {
    const p = splitForSpeech(N.text);
    if (p.length) serverVoiceFor(p, 0).catch(() => {});
  }
}

// 한 문장을 읽고 다음 문장으로 넘어갑니다.
function readSentence(again = 0) {
  const R = reader;
  if (!R || R.off) return;
  const n = ++R.n;
  const t = R.parts[R.c];
  const ok = () => reader === R && R.n === n;
  clearTimeout(R.tm);
  if (!t)
    return void (R.tm = setTimeout(() => {
      if (ok()) readItem(R.i + 1);
    }, 350));
  if (useServerVoice) return void readWithServerVoice(R, n);
  const u = (R.u = new SpeechSynthesisUtterance(t));
  const l = detectLanguage(t);
  const v = voiceFor(l);
  u.voice = v;
  u.lang = v.lang;
  u.rate = readSpeed * 1.05;
  let began = false;
  const next = () => {
    if (!ok()) return;
    R.c++;
    readSentence();
  };
  const fail = () => {
    R.n++;
    stopVoice();
    if (!window.CLOUD) {
      useServerVoice = true;
      return readSentence();
    }
    R.off = true;
    drawReader('소리가 나오지 않아요. 계속을 눌러 주세요.');
  };
  u.onstart = () => {
    began = true;
  };
  u.onend = next;
  u.onerror = (e) => {
    if (!ok()) return;
    if (/cancel|interrupt/.test(e.error) && again < 2)
      R.tm = setTimeout(() => {
        if (ok()) readSentence(again + 1);
      }, 250);
    else fail();
  };
  R.tm = setTimeout(() => {
    if (!ok()) return;
    speechSynthesis.speak(u);
    R.tm = setTimeout(() => {
      if (!ok()) return;
      if (!began) fail();
      else
        R.tm = setTimeout(
          () => {
            if (ok()) {
              R.n++;
              stopVoice();
              R.c++;
              readSentence();
            }
          },
          (t.length * 600) / readSpeed + 8000,
        );
    }, 4000);
  }, 60);
}

readerBar.onclick = (e) => {
  const a = e.target.closest('[data-r]')?.dataset.r;
  const R = reader;
  if (!a || !R) return;
  if (a === 'x') return stopReading();
  if (a === 'p') {
    R.off = !R.off;
    R.n++;
    clearTimeout(R.tm);
    stopVoice();
    drawReader();
    if (!R.off) {
      player?.pause(true);
      readSentence();
    }
    return;
  }
  if (a === 's') {
    const S = [0.8, 1, 1.25, 1.5, 2];
    readSpeed = S[(S.indexOf(readSpeed) + 1) % S.length];
    setting('rdSpeed', readSpeed);
    R.n++;
    clearTimeout(R.tm);
    stopVoice();
    drawReader();
    if (!R.off) readSentence();
    return;
  }
  R.off = false;
  readItem(R.i + +a);
};

$('rdl').onclick = () => startReading('list');

$('rdp').onclick = () => startReading('page');

drawReader();

addEventListener('pagehide', stopReading);
