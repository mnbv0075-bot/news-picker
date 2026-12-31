// 오늘의 쇼츠: 대본은 서버의 AI가 쓰고, 그림과 움직임과 목소리는 이 화면에서 만듭니다. 위아래로 넘겨 봅니다.

let shortsData = { list: [] }; // 오늘의 쇼츠
let shortsLoading = false; // 쇼츠를 만드는 중인지
let player = null; // 지금 재생하는 쇼츠의 상태
let openShortsFirst = false; // 메뉴를 누르면 첫 쇼츠를 바로 열지
let shortsTab = 'today'; // 오늘의 쇼츠(today)인지 저장한 쇼츠(saved)인지
let savedShorts = readList('stSaved'); // 저장한 쇼츠
let likedShorts = new Set(readList('stLike')); // 좋아요를 누른 쇼츠
let soundOn = setting('stSound') !== '0'; // 소리를 켰는지
let shortsSpeed = +setting('stSpeed') || 1; // 재생 속도
let seenShorts = new Set(readList('stSeen')); // 끝까지 본 쇼츠
let audioContext = null; // 효과음을 내는 도구

for (const s of savedShorts) s.items = rememberNews(s.items || []);

// 지금 갈래의 쇼츠 목록.
const currentShorts = () => (shortsTab === 'saved' ? savedShorts : shortsData.list);

// id로 쇼츠를 찾습니다.
const findShorts = (id) => shortsData.list.find((s) => s.id === id) || savedShorts.find((s) => s.id === id);

// 쇼츠의 id인지 봅니다.
const isShortsId = (id) => /^s[0-9a-f]{12}$/.test(id || '');

// 사진이 없을 때 쓰는 배경색
const SHORTS_COLORS = [
  ['#ff7a18', '#af2c78'],
  ['#12b886', '#0b5ed7'],
  ['#f03e8a', '#5f3dc4'],
  ['#f59f00', '#d6336c'],
  ['#22a6f2', '#5b2be0'],
  ['#7bc043', '#0c8599'],
];

// 쇼츠 단추 그림(SVG 경로).
const SHORTS_ICONS = {
  play: 'M8 5l11 7-11 7z',
  pause: 'M7 5h3v14H7zM14 5h3v14h-3z',
  on: 'M4 9h4l5-4v14l-5-4H4zM16 9q2 3 0 6M18.500 6.500q4 5.500 0 11',
  mute: 'M4 9h4l5-4v14l-5-4H4zM16.500 9.500l5 5M21.500 9.500l-5 5',
  like: 'M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20z',
  ask: 'M4 5h16v11h-8l-4 4v-4H4zM8 9h8M8 12h5',
  save: 'M6 4h12v16l-6-4.500L6 20z',
  share: 'M13 5l8 7-8 7v-4.500C8 14.500 5 16 3 19c0-6 4-9.500 10-9.500z',
  src: 'M6 3h8l4 4v14H6zM9 12h6M9 16h6',
};

// 등장인물 이름과 그림: a는 뉴삐, b는 부엉박사.
const CHARACTERS = {
  a: [
    '뉴삐',
    '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="312" viewBox="0 0 100 104" aria-hidden="true"><g class="bd"><path d="M43 10q3-11 7-2 6-9 7 3" fill="none" stroke="#f08c00" stroke-width="4" stroke-linecap="round"/><ellipse cx="50" cy="56" rx="40" ry="45" fill="#ffd43b"/><ellipse cx="50" cy="75" rx="25" ry="22" fill="#fff3bf"/><path d="M11 58q-10 9 2 20M89 58q10 9-2 20" fill="#fcc419" stroke="#fab005" stroke-width="3"/><circle cx="35" cy="42" r="7.500" fill="#221a12"/><circle cx="65" cy="42" r="7.500" fill="#221a12"/><circle cx="37.500" cy="39.500" r="2.600" fill="#fff"/><circle cx="67.500" cy="39.500" r="2.600" fill="#fff"/><circle cx="24" cy="54" r="5" fill="#ffa8a8"/><circle cx="76" cy="54" r="5" fill="#ffa8a8"/><path class="mo" d="M40 53h20l-10 13z" fill="#f76707" stroke="#d9480f" stroke-width="2" stroke-linejoin="round"/></g></svg>',
  ],
  b: [
    '부엉박사',
    '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="312" viewBox="0 0 100 104" aria-hidden="true"><g class="bd"><path d="M16 28l4-22 20 12h20L80 6l4 22z" fill="#5c4a8a"/><ellipse cx="50" cy="57" rx="40" ry="45" fill="#7a66b3"/><ellipse cx="50" cy="78" rx="26" ry="21" fill="#e5dbff"/><path d="M38 72l5 4 5-4M52 72l5 4 5-4M45 83l5 4 5-4" fill="none" stroke="#7a66b3" stroke-width="2.500"/><circle cx="33" cy="42" r="16" fill="#fff" stroke="#2b2140" stroke-width="3.500"/><circle cx="67" cy="42" r="16" fill="#fff" stroke="#2b2140" stroke-width="3.500"/><path d="M49 42h2" stroke="#2b2140" stroke-width="4"/><circle cx="35" cy="42" r="7" fill="#2b2140"/><circle cx="65" cy="42" r="7" fill="#2b2140"/><circle cx="37" cy="39.500" r="2.300" fill="#fff"/><circle cx="67" cy="39.500" r="2.300" fill="#fff"/><path class="mo" d="M43 54h14l-7 12z" fill="#ffa94d" stroke="#e8590c" stroke-width="2" stroke-linejoin="round"/><path d="M22 14l28-11 28 11-28 10z" fill="#2b2140"/><path d="M76 15v13" stroke="#ffd43b" stroke-width="3"/></g></svg>',
  ],
};

// 제목은 가운데와 가까운 띄어쓰기에서 두 줄로, 자막은 한눈에 읽히게 짧게 나눕니다.
const splitTitle = (t) => {
  const W = t.split(' ');
  if (W.length < 2) return ['', t];
  let b = 1;
  let d = 1e9;
  for (let i = 1; i < W.length; i++) {
    const x = Math.abs(W.slice(0, i).join(' ').length - W.slice(i).join(' ').length);
    if (x < d) {
      d = x;
      b = i;
    }
  }
  return [W.slice(0, b).join(' '), W.slice(b).join(' ')];
};

// 자막을 짧게 나누고, 각 조각이 시작하는 글자 위치도 함께 돌려줍니다.
const splitCaption = (t) => {
  const o = [];
  let c = '';
  let at = 0;
  let p = 0;
  for (const w of t.split(' ')) {
    if (c && (c + ' ' + w).length > 13) {
      o.push([c, at]);
      c = '';
      at = p;
    }
    c += (c ? ' ' : '') + w;
    p += w.length + 1;
    if (/[.!?]$/.test(w) && c.length > 4) {
      o.push([c, at]);
      c = '';
      at = p;
    }
  }
  if (c) o.push([c, at]);
  return o;
};

// 크게 강조할 자막인지 봅니다. 숫자나 핵심 낱말이 있으면 강조합니다.
const isKeyCaption = (t, big) =>
  /\d/.test(t) ||
  (!!big &&
    big
      .replace(/[^0-9a-z가-힣 ]/gi, '')
      .split(' ')
      .some((w) => w.length > 1 && t.includes(w)));

// "새벽일보 외 2곳"처럼 출처를 씁니다.
const sourceNames = (s) => {
  const N = [...new Set(s.items.map((x) => x.name))];
  return N[0] ? N[0] + (N.length > 1 ? ' 외 ' + (N.length - 1) + '곳' : '') : '';
};

// 쇼츠 목록.
function drawShortsList() {
  $('more').hidden = true;
  drawSelectBar();
  const list = currentShorts();
  const sv = shortsTab === 'saved';
  $('when').textContent = sv
    ? '저장한 쇼츠 ' + list.length + '편. 이 기기에만 남아요.'
    : (list.length
        ? new Date(shortsData.at).toLocaleString('ko-KR', {
            month: 'long',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          }) +
          '에 만든 쇼츠 ' +
          list.length +
          '편이에요.'
        : '') +
      (shortsLoading
        ? list.length
          ? ' 새 쇼츠를 만드는 중이에요.'
          : '뉴삐와 부엉박사가 대본을 외우는 중이에요. 1분쯤 걸려요.'
        : '');
  $('list').innerHTML =
    list
      .map((s) => {
        const c = coverNews(s);
        return (
          '<div class="r ' +
          (currentId === s.id ? 'on' : '') +
          '" data-o="' +
          s.id +
          '"><div class="x"><button>' +
          escapeHtml(s.hook) +
          '</button><small><span class="tn ' +
          (s.tone === 'calm' ? 'c' : '') +
          '">' +
          (s.tone === 'calm' ? '차분하게' : '재미있게') +
          '</span>' +
          s.outlets +
          '개 매체' +
          (seenShorts.has(s.id) ? ', 봤어요' : '') +
          '</small></div>' +
          (c ? thumbnailHtml(c).replace('</div>', '<i></i></div>') : '') +
          '</div>'
        );
      })
      .join('') ||
    (sv
      ? '<p class="hd">아직 저장한 쇼츠가 없어요. 쇼츠 옆의 저장을 눌러 보세요.</p>'
      : shortsLoading
        ? ''
        : '<p class="hd err">' +
          escapeHtml(shortsData.error || '아직 쇼츠가 없어요.') +
          ' 새로 가져오기를 눌러 주세요.</p>');
  removeBrokenImages($('list'));
}

// 쇼츠를 가져옵니다. 만드는 중이면 기다립니다.
async function loadShorts(now) {
  const jump = () => {
    const f = currentShorts()[0];
    if (currentTab !== 'st' || !f) return;
    if (isWide()) {
      if (!isShortsId(currentId) || !$('stf')) autoOpen(f.id);
    } else if (openShortsFirst) goTo(f.id);
    openShortsFirst = false;
  };
  if (shortsLoading) return;
  if (shortsData.list.length && !now) jump();
  const put = (d) => {
    for (const s of d.list) s.items = rememberNews(s.items);
    const p = player && shortsData.list.includes(player.s) && !d.list.some((s) => s.id === player.s.id);
    if (p) d.list = [...d.list, player.s];
    shortsData = d;
    shortsLoading = d.working;
    if (currentTab === 'st') {
      drawShortsList();
      jump();
    }
  };
  try {
    if (!shortsData.list.length) {
      shortsLoading = true;
      if (currentTab === 'st') drawShortsList();
    }
    let r = await postJson('/api/shorts', { now });
    let d = await r.json();
    if (!r.ok) throw Error(d.error);
    put(d);
    if (d.working) {
      r = await postJson('/api/shorts', { wait: true });
      d = await r.json();
      if (!r.ok) throw Error(d.error);
      put(d);
    }
    if (isShortsId(location.hash.slice(1)) && !player) handleRoute();
  } catch (e) {
    shortsLoading = false;
    shortsData.error = errorText(e);
    if (currentTab === 'st') drawShortsList();
  }
}

// 효과음 도구를 준비합니다.
const getAudioContext = () => {
  audioContext ??= new AudioContext();
  if (audioContext.state === 'suspended') audioContext.resume();
  return audioContext;
};

// 효과음을 냅니다(pop 장면, yes 정답, no 오답).
function playEffect(k, to, when = 0) {
  if (!soundOn && !to) return;
  try {
    const c = getAudioContext();
    const t = c.currentTime + when;
    for (const [f, d, l, w] of {
      pop: [
        [520, 0, 0.07, 'sine'],
        [880, 0.05, 0.08, 'sine'],
      ],
      yes: [
        [660, 0, 0.12, 'triangle'],
        [880, 0.12, 0.12, 'triangle'],
        [1320, 0.24, 0.25, 'triangle'],
      ],
      no: [
        [220, 0, 0.18, 'sawtooth'],
        [165, 0.18, 0.32, 'sawtooth'],
      ],
    }[k]) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = w;
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(k === 'pop' ? 0.05 : 0.09, t + d + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + l);
      o.connect(g).connect(to || c.destination);
      o.start(t + d);
      o.stop(t + d + l + 0.02);
    }
  } catch {}
}

// 기기에서 가장 자연스러운 한국어 목소리를 고릅니다.
const koreanVoice = () => {
  const V = speechSynthesis.getVoices().filter((v) => /^ko/i.test(v.lang));
  const p = (v) =>
    (/natural|online/i.test(v.name) ? 4 : 0) +
    (/google/i.test(v.name) ? 3 : 0) +
    (/yuna|유나|sunhi/i.test(v.name) ? 1 : 0);
  return V.sort((a, b) => p(b) - p(a))[0];
};

if (window.speechSynthesis) speechSynthesis.getVoices();

let useServerVoice = false; // 브라우저 음성이 실패하는 PC가 있어, 그때는 서버가 윈도우 음성으로 만든 소리를 받아 틉니다.

// 서버가 만든 목소리를 트는 재생기
const audioPlayer = new Audio();

// 받아 둔 목소리
const voiceCache = new Map();

// 나오고 있는 목소리를 모두 멈춥니다.
const stopVoice = () => {
  window.speechSynthesis?.cancel();
  audioPlayer.onended = audioPlayer.onerror = audioPlayer.ontimeupdate = null;
  audioPlayer.pause();
};

// 서버에서 목소리를 받아 옵니다. 한 번 받은 것은 다시 쓰고, 오래된 것은 지웁니다.
const loadVoice = (scenes, calm) => {
  const k = JSON.stringify([scenes, calm]);
  if (!voiceCache.has(k)) {
    const p = (async () => {
      const r = await postJson('/api/voice', { scenes, calm });
      if (!r.ok) throw 0;
      return (await r.json()).wavs.map((b) =>
        URL.createObjectURL(
          new Blob([Uint8Array.from(atob(b), (x) => x.charCodeAt(0))], { type: 'audio/wav' }),
        ),
      );
    })();
    voiceCache.set(k, p);
    p.catch(() => voiceCache.delete(k));
    if (voiceCache.size > 16) {
      const [o, q] = voiceCache.entries().next().value;
      voiceCache.delete(o);
      q.then(
        (list) => list.forEach((u) => URL.revokeObjectURL(u)),
        () => {},
      );
    }
  }
  return voiceCache.get(k);
};

// 받은 목소리를 틉니다.
const playVoice = (u, rate, end, bad, time) => {
  stopVoice();
  audioPlayer.src = u;
  audioPlayer.playbackRate = audioPlayer.defaultPlaybackRate = rate;
  audioPlayer.onended = end;
  audioPlayer.onerror = bad;
  audioPlayer.ontimeupdate = () => {
    if (audioPlayer.duration) time?.(audioPlayer.currentTime / audioPlayer.duration);
  };
  audioPlayer.play().catch((e) => {
    if (e.name !== 'AbortError') bad();
  });
};

// 글을 읽는 데 걸릴 시간을 글자 수로 어림합니다.
const readingTime = (t) => Math.max(1700, t.replace(/\s/g, '').length * 150 + 500) / shortsSpeed;

// 한 문장을 읽고 끝나면 이어 갑니다. 목소리가 없거나 막혀 있으면 글자 수로 시간을 잽니다.
function speakLine(P, who, text, done, mark) {
  stopReading();
  clearTimeout(P.tm);
  const n = ++P.n;
  const ok = () => P.n === n && player === P;
  const calm = P.s.tone === 'calm';
  const end = () => {
    if (!ok()) return;
    P.n++;
    clearTimeout(P.tm);
    P.tm = setTimeout(() => {
      if (player === P && !P.off) done();
    }, 160 / shortsSpeed);
  };
  const quiet = () => {
    clearTimeout(P.tm);
    P.tm = setTimeout(end, readingTime(text));
  };
  const v = window.speechSynthesis && koreanVoice();
  const srv = async () => {
    clearTimeout(P.tm);
    let a;
    try {
      const S = P.s.scenes;
      const i = S.findIndex((c) => c.say === text && c.who === who);
      a =
        i >= 0
          ? (
              await loadVoice(
                S.map(({ who, say }) => ({ who, say })),
                calm,
              )
            )[i]
          : (await loadVoice([{ who, say: text }], calm))[0];
    } catch {}
    if (!ok()) return;
    if (!a) return quiet();
    P.tm = setTimeout(end, readingTime(text) * 3 + 5000);
    playVoice(
      a,
      shortsSpeed,
      end,
      () => {
        if (ok()) quiet();
      },
      (f) => {
        if (ok() && f > 0) mark?.(Math.floor(f * text.length * 1.04));
      },
    );
  };
  stopVoice();
  if (!soundOn) return quiet();
  if (useServerVoice || !v) return window.CLOUD ? quiet() : srv();
  const u = (P.u = new SpeechSynthesisUtterance(text));
  u.voice = v;
  u.lang = 'ko-KR';
  u.pitch = who === 'a' ? (calm ? 1.2 : 1.6) : calm ? 0.95 : 0.85;
  u.rate = (calm ? 1.05 : who === 'a' ? 1.25 : 1.18) * shortsSpeed;
  let began = false;
  let gone = false;
  const bad = () => {
    if (gone || !ok()) return;
    gone = true;
    stopVoice();
    if (began || window.CLOUD) quiet();
    else {
      useServerVoice = true;
      srv();
    }
  };
  u.onstart = () => {
    began = true;
  };
  u.onboundary = (e) => {
    if (P.n === n && e.charIndex > 0) mark?.(e.charIndex);
  };
  u.onend = () => {
    if (!gone) end();
  };
  u.onerror = bad;
  P.tm = setTimeout(() => {
    if (!ok()) return;
    speechSynthesis.speak(u);
    P.tm = setTimeout(() => {
      if (!ok() || gone) return;
      if (!began) bad();
      else
        P.tm = setTimeout(
          () => {
            stopVoice();
            end();
          },
          readingTime(text) * 3,
        );
    }, 2500);
  }, 60);
}

// 재생을 끝냅니다.
function stopShorts(stay) {
  const P = player;
  player = null;
  if (P) {
    clearTimeout(P.tm);
    clearTimeout(P.cl);
    P.cap?.forEach(clearTimeout);
    stopVoice();
  }
  if (!stay) document.body.classList.remove('sting');
}

// 두 줄 제목.
const titleHtml = (s) => {
  const [a, b] = splitTitle(s.hook);
  return (a ? '<span>' + escapeHtml(a) + '</span>' : '') + '<b>' + escapeHtml(b) + '</b>';
};

// 제목 글자를 작게 해야 하는지 봅니다.
const isLongTitle = (s) => splitTitle(s.hook).some((t) => t.length > 10);

// 쇼츠에 쓸 사진 주소를 모읍니다. 기사 사진이 먼저입니다.
const shortsImages = (s) => {
  const p = s.items.filter((x) => x.image);
  return [...p.filter((x) => x.type === 'article'), ...p.filter((x) => x.type !== 'article')]
    .map((x) => x.image)
    .slice(0, 6);
};

// 주소를 CSS에 안전하게 넣습니다.
const cssUrl = (u) => 'url("' + u.replace(/["\\\n]/g, encodeURIComponent) + '")';

// 쇼츠 한 편의 화면.
function slideHtml(s, k) {
  const p = shortsImages(s)[0];
  const [c1, c2] = SHORTS_COLORS[k % SHORTS_COLORS.length];
  const bt = (a, i, t, on) =>
    '<button data-s="' +
    a +
    '"' +
    (on === undefined ? '' : ' aria-pressed="' + on + '"') +
    '><i>' +
    iconHtml(SHORTS_ICONS[i]) +
    '</i>' +
    t +
    '</button>';
  return (
    '<section class="sl ' +
    (s.tone === 'calm' ? 'calm' : '') +
    '" data-id="' +
    s.id +
    '" aria-label="' +
    escapeHtml(s.hook) +
    '" style="--c1:' +
    c1 +
    ';--c2:' +
    c2 +
    '"><div class="amb"></div><div class="stv"><div class="tp"><button data-s="play" aria-label="멈춤, 재생"></button><button data-s="snd" aria-label="소리"></button><button data-s="spd" aria-label="속도"></button></div><div class="ti ' +
    (isLongTitle(s) ? 'lg' : '') +
    '">' +
    titleHtml(s) +
    '</div><div class="im">' +
    (p ? '<img src="' + escapeHtml(p) + '" alt="" referrerpolicy="no-referrer" loading="lazy">' : '') +
    '</div><div class="emo"></div><div class="cp" aria-live="off"></div><div class="sch a">' +
    CHARACTERS.a[1] +
    '</div><div class="sch b">' +
    CHARACTERS.b[1] +
    '</div><div class="ft"><b>출처 ' +
    escapeHtml(sourceNames(s)) +
    '</b>AI가 뉴스로 만든 쇼츠라 틀릴 수 있어요.<br>비유와 농담은 재미로 넣었어요.</div><div class="spl" hidden><b>' +
    iconHtml(SHORTS_ICONS.play) +
    '</b></div><div class="pg"><i></i></div></div><div class="rl">' +
    bt('like', 'like', '좋아요', likedShorts.has(s.id)) +
    bt('ask', 'ask', '질문') +
    bt(
      'save',
      'save',
      '저장',
      savedShorts.some((x) => x.id === s.id),
    ) +
    bt('share', 'share', '공유') +
    bt('src', 'src', '원문') +
    '</div></section>'
  );
}

let slideObserver = null; // 어느 쇼츠가 화면에 보이는지 살피는 도구

// 쇼츠를 열고 재생합니다.
function openShorts(id) {
  let list = currentShorts();
  if (!list.some((s) => s.id === id))
    list =
      savedShorts.some((s) => s.id === id) && !shortsData.list.some((s) => s.id === id)
        ? savedShorts
        : shortsData.list;
  const s = list.find((x) => x.id === id);
  if (!s) {
    stopShorts();
    $('page').innerHTML =
      '<p class="meta">' +
      (shortsData.at
        ? '지난 쇼츠라 더 볼 수 없어요. 목록에서 새 쇼츠를 골라 주세요.'
        : '쇼츠를 불러오고 있어요.') +
      '</p>';
    if (!shortsData.at) loadShorts();
    return;
  }
  document.body.classList.add('sting');
  const key = list.map((x) => x.id).join();
  let F = $('stf');
  if (!F || F.dataset.key !== key) {
    stopShorts(true);
    $('page').innerHTML =
      '<div id="stf" tabindex="0" aria-label="쇼츠. 위아래 화살표로 넘기고, 스페이스로 멈춰요."></div>';
    F = $('stf');
    F.dataset.key = key;
    F.innerHTML = list.map(slideHtml).join('');
    for (const i of F.querySelectorAll('.im img')) i.onerror = () => i.remove();
    bindShorts(F);
    slideObserver?.disconnect();
    slideObserver = new IntersectionObserver(
      (E) => {
        for (const e of E)
          if (e.isIntersecting && F.isConnected) {
            const i = e.target.dataset.id;
            if (player?.s.id !== i && i !== F.dataset.to) {
              currentId = i;
              history.replaceState(null, '', '#' + i);
              for (const r of $('list').querySelectorAll('.r')) r.classList.toggle('on', r.dataset.o === i);
              playShorts(e.target);
              if (!$('chat').hidden) drawContext();
            }
          }
      },
      { root: F, threshold: 0.65 },
    );
    for (const e of F.children) slideObserver.observe(e);
  }
  const el = [...F.children].find((e) => e.dataset.id === id);
  if (player?.s.id === id) return player.pause(false);
  F.dataset.to = id;
  el.scrollIntoView({ block: 'start', behavior: 'instant' });
  playShorts(el);
  delete F.dataset.to;
  F.focus({ preventScroll: true });
}

// 다음(1)이나 이전(-1) 쇼츠로 넘깁니다.
function moveShorts(d) {
  const e = player?.el;
  const n = d > 0 ? e?.nextElementSibling : e?.previousElementSibling;
  if (!n) return false;
  n.scrollIntoView({
    block: 'start',
    behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth',
  });
  return true;
}

// 쇼츠 한 편을 재생합니다. 장면, 자막, 퀴즈, 멈춤을 모두 여기에서 다룹니다.
function playShorts(el) {
  stopShorts(true);
  const s = findShorts(el.dataset.id);
  if (!s) return;
  const calm = s.tone === 'calm';
  const P = (player = { s, el, i: 0, n: 0, off: false, cap: [], pics: shortsImages(s) });
  const q = (c) => el.querySelector(c);
  const sv = q('.stv');
  const N = s.scenes.length;
  q('.sqz')?.remove();
  sv.classList.remove('off');
  q('.spl').hidden = true;
  if (P.pics[0]) q('.amb').style.backgroundImage = cssUrl(P.pics[0]);
  const lab = () => {
    q('[data-s=play]').innerHTML = iconHtml(P.off ? SHORTS_ICONS.play : SHORTS_ICONS.pause);
    q('[data-s=snd]').innerHTML = iconHtml(soundOn ? SHORTS_ICONS.on : SHORTS_ICONS.mute);
    q('[data-s=spd]').textContent = shortsSpeed + 'x';
  };
  const bar = (f) => {
    q('.pg i').style.width = f * 100 + '%';
  };
  const image = (i) => {
    const src = P.pics.length && P.pics[i % P.pics.length];
    if (!src) return;
    const im = new Image();
    im.referrerPolicy = 'no-referrer';
    im.alt = '';
    im.className = 'k' + (i % 4);
    im.onload = () => {
      if (player !== P || P.i !== i) return;
      const B = q('.im');
      B.append(im);
      setTimeout(() => {
        while (B.children.length > 1) B.firstChild.remove();
      }, 260);
    };
    im.onerror = () => {
      P.pics = P.pics.filter((x) => x !== src);
      if (player === P && P.i === i) image(i);
    };
    im.src = src;
  };
  const cap = (c, b) => {
    const e = q('.cp');
    e.className = 'cp ' + c.who + (!calm && isKeyCaption(b[0], c.big) ? ' hot' : '');
    e.innerHTML = '<span>' + escapeHtml(b[0].replace(/[.,]$/, '')) + '</span>';
  };
  const scene = (i) => {
    if (player !== P) return;
    q('.sqz')?.remove();
    i = Math.max(0, i);
    if (i >= N) return finish();
    P.i = i;
    const c = s.scenes[i];
    const T1 = readingTime(c.say);
    const B = splitCaption(c.say);
    image(i);
    q('.emo').innerHTML = c.em ? '<span>' + escapeHtml(c.em) + '</span>' : '';
    for (const w of 'ab') q('.sch.' + w).classList.toggle('tk', w === c.who);
    if (!calm) playEffect('pop');
    let at = 0;
    const to = (n) => {
      if ((n <= at && n) || P.off || player !== P || P.i !== i) return;
      at = n;
      cap(c, B[n]);
      bar((i + (n + 1) / B.length) / N);
    };
    P.cap.forEach(clearTimeout);
    to(0);
    P.cap = B.slice(1).map((b, n) => setTimeout(() => to(n + 1), (T1 * 0.92 * b[1]) / c.say.length + 100));
    speakLine(
      P,
      c.who,
      c.say,
      () => scene(i + 1),
      (k) => {
        P.cap.forEach(clearTimeout);
        let n = 0;
        while (B[n + 1] && B[n + 1][1] <= k) n++;
        to(n);
      },
    );
  };
  const over = (html) => {
    q('.sqz')?.remove();
    const d = document.createElement('div');
    d.className = 'sqz';
    d.innerHTML = html;
    sv.append(d);
    return d;
  };
  const last = () => {
    if (player !== P) return;
    P.i = N + 1;
    if (!moveShorts(1))
      over(
        '<h2>오늘의 쇼츠를<br>다 봤어요!</h2><button data-s="again">이 쇼츠 다시 보기</button><button data-s="first">처음부터 보기</button>',
      );
  };
  const finish = () => {
    bar(1);
    P.i = N;
    q('.cp').innerHTML = q('.emo').innerHTML = '';
    for (const e of el.querySelectorAll('.sch')) e.classList.remove('tk');
    if (!seenShorts.has(s.id)) {
      seenShorts.add(s.id);
      setting('stSeen', JSON.stringify([...seenShorts].slice(-60)));
      if (currentTab === 'st') drawShortsList();
    }
    if (!s.quiz) return last();
    const z = s.quiz;
    const d = over(
      '<p>깜짝 퀴즈!</p><h2>' +
        escapeHtml(z.q) +
        '</h2>' +
        z.a.map((a, n) => '<button data-a="' + n + '">' + escapeHtml(a) + '</button>').join('') +
        '<p class="ex" aria-live="polite"></p>',
    );
    const pick = (n) => {
      if (d.dataset.on) return;
      d.dataset.on = 1;
      const y = n === z.ok;
      [...d.querySelectorAll('[data-a]')].forEach((b, m) => {
        b.disabled = true;
        b.style.opacity = 1;
        if (m === z.ok) b.classList.add('yes');
        else if (m === n) b.classList.add('no');
      });
      const t = (n === -1 ? '정답은 ' + z.a[z.ok] + '. ' : y ? '정답이에요! ' : '아쉬워요! ') + z.why;
      d.querySelector('.ex').textContent = t;
      if (n >= 0) playEffect(y ? 'yes' : 'no');
      speakLine(P, 'b', t, last);
    };
    d.onclick = (e) => {
      const b = e.target.closest('[data-a]');
      if (b) {
        if (P.off) pause(false);
        pick(+b.dataset.a);
      }
    };
    P.quiz = () =>
      speakLine(P, 'a', z.q, () => {
        P.tm = setTimeout(() => {
          if (player === P && !P.off) pick(-1);
        }, 8000);
      });
    P.quiz();
  };
  const pause = (on) => {
    if (player !== P || P.off === on) return;
    P.off = on;
    sv.classList.toggle('off', on);
    q('.spl').hidden = !on || !!q('.sqz');
    lab();
    if (on) {
      P.n++;
      clearTimeout(P.tm);
      P.cap.forEach(clearTimeout);
      stopVoice();
    } else if (P.i < N) scene(P.i);
    else if (P.i === N) {
      if (q('.sqz') && !q('.sqz').dataset.on) P.quiz();
      else last();
    }
  };
  P.pause = pause;
  P.lab = lab;
  P.redo = () => {
    lab();
    if (!P.off && P.i < N) scene(P.i);
    else if (!soundOn) stopVoice();
  };
  P.step = (d) => {
    if (P.off) pause(false);
    scene(Math.min(P.i, N) + d);
  };
  lab();
  scene(0);
}

// 좋아요를 누르거나 취소합니다.
function likeShorts(id, on) {
  on ??= !likedShorts.has(id);
  on ? likedShorts.add(id) : likedShorts.delete(id);
  setting('stLike', JSON.stringify([...likedShorts].slice(-200)));
  const e = [...$('stf').children].find((e) => e.dataset.id === id);
  e.querySelector('[data-s=like]').setAttribute('aria-pressed', on);
  if (on) {
    const b = document.createElement('div');
    b.className = 'hrt';
    b.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + SHORTS_ICONS.like + '"/></svg>';
    e.querySelector('.stv').append(b);
    setTimeout(() => b.remove(), 850);
  }
}

// 쇼츠를 저장하거나 뺍니다.
function saveShorts(s, b) {
  const i = savedShorts.findIndex((x) => x.id === s.id);
  if (i >= 0) savedShorts.splice(i, 1);
  else savedShorts.unshift(s);
  savedShorts = savedShorts.slice(0, 30);
  setting(
    'stSaved',
    JSON.stringify(
      savedShorts.map((x) => ({
        ...x,
        items: x.items.map((y) => ({ ...y, desc: (y.desc || '').slice(0, 200) })),
      })),
    ),
  );
  b.setAttribute('aria-pressed', i < 0);
  if (currentTab === 'st') drawScreen();
}

// 쇼츠 화면의 단추, 화면 누르기, 키보드를 연결합니다.
function bindShorts(F) {
  const act = (a, b) => {
    const P = player;
    if (!P) return;
    const s = P.s;
    if (a === 'play') P.pause(!P.off);
    if (a === 'snd') {
      soundOn = !soundOn;
      setting('stSound', soundOn ? '1' : '0');
      P.redo();
    }
    if (a === 'spd') {
      shortsSpeed = shortsSpeed >= 1.5 ? 1 : shortsSpeed + 0.25;
      setting('stSpeed', shortsSpeed);
      P.redo();
    }
    if (a === 'like') likeShorts(s.id);
    if (a === 'save') saveShorts(s, b);
    if (a === 'ask') {
      P.pause(true);
      openChat(true);
    }
    if (a === 'share') {
      P.pause(true);
      openShare(s);
    }
    if (a === 'src') {
      P.pause(true);
      showShortsSources(s);
    }
    if (a === 'again') playShorts(P.el);
    if (a === 'first') F.firstElementChild.scrollIntoView({ block: 'start', behavior: 'instant' });
  };
  // 한 번 누르면 멈춤, 두 번 누르면 좋아요입니다.
  F.onclick = (e) => {
    const b = e.target.closest('[data-s]');
    if (b) return act(b.dataset.s, b);
    if (!e.target.closest('.stv') || e.target.closest('.sqz') || !player) return;
    const P = player;
    if (P.cl) {
      clearTimeout(P.cl);
      P.cl = 0;
      likeShorts(P.s.id, true);
    } else
      P.cl = setTimeout(() => {
        P.cl = 0;
        if (player === P) P.pause(!P.off);
      }, 240);
  };
  F.onkeydown = (e) => {
    if (e.target !== F || !player) return;
    const f = {
      ' ': () => player.pause(!player.off),
      ArrowRight: () => player.step(1),
      ArrowLeft: () => player.step(-1),
      ArrowDown: () => moveShorts(1),
      ArrowUp: () => moveShorts(-1),
    }[e.key];
    if (f) {
      e.preventDefault();
      f();
    }
  };
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) player?.pause(true);
});

addEventListener('pagehide', () => stopShorts());
