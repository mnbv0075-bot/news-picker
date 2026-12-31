// 세계 지도: 나라나 도시를 누르면 그곳의 날씨와 뉴스를 보여 줍니다.

// 지역 나누기 단추
const MAP_REGIONS = [
  ['kr', '한국'],
  ['as', '아시아'],
  ['eu', '유럽'],
  ['am', '아메리카'],
  ['af', '아프리카'],
  ['oc', '오세아니아'],
];

// 지역마다 지도에서 보여 줄 네모 범위
const REGION_BOXES = {
  kr: [849, 203, 864, 221],
  as: [597, 146, 908, 344],
  eu: [433, 76, 625, 215],
  am: [42, 71, 403, 487],
  af: [450, 209, 644, 418],
  oc: [811, 294, 1000, 458],
};

let world = null; // 지도 자료(나라와 도시)
let worldPromise = null; // 지도 자료를 받는 중이면 그 작업
let mapRegion = 'kr'; // 고른 지역
let mapView = { k: 1, x: 0, y: 0 }; // 지도의 확대 정도(k)와 위치(x, y)
let mapElement = null; // 만들어 둔 지도 요소
let mapNewsLang = 'ko'; // 지역 뉴스의 언론(ko 한국, en 해외)

// 받아 둔 날씨
const weatherCache = new Map();

// 받아 둔 지역 뉴스
const placeNewsCache = new Map();

// 나라(w-KR)나 도시(wc-123)의 id인지 봅니다.
const isPlaceId = (id) => /^(w-[A-Z]{2}|wc-\d{1,12})$/.test(id || '');

// PC처럼 넓은 화면인지 봅니다.
const isWide = () => innerWidth >= 900;

// 주소에서 JSON을 받아 옵니다. 실패하면 오류를 냅니다.
const getJson = async (u) => {
  const r = await fetch(u);
  const d = await r.json();
  if (!r.ok) throw Error(d.error || '가져오지 못했어요.');
  return d;
};

// 오류를 사용자가 읽을 말로 바꿉니다.
const errorText = (e) => (e.message === 'Failed to fetch' ? '서버에 연결하지 못했어요.' : e.message);

// 지도 자료를 한 번만 받아 옵니다.
const loadWorld = () =>
  world
    ? Promise.resolve(world)
    : (worldPromise ??= getJson('/world.json')
        .then((w) => {
          w.by = new Map(w.countries.map((c) => ['w-' + c.i, c]));
          for (const c of w.cities) w.by.set('wc-' + c.i, c);
          return (world = w);
        })
        .finally(() => {
          worldPromise = null;
        }));

// 도시가 속한 나라를 찾습니다.
const countryOf = (t) => (t.d !== undefined ? t : world.by.get('w-' + t.c));

// 나라의 대표 도시를 찾습니다.
const capitalOf = (c) => world.cities.find((t) => t.c === c.i && t.k);

// 지도를 만듭니다. 끌기, 확대, 누르기도 여기에서 처리합니다.
function createMap() {
  if (mapElement) return mapElement;
  const m = (mapElement = document.createElement('div'));
  m.id = 'wm';
  m.innerHTML =
    '<svg role="img" aria-label="세계 지도. 나라나 도시를 누르면 날씨와 뉴스를 볼 수 있어요. 키보드로는 목록에서 고르세요."><g>' +
    world.countries.map((c) => '<path data-w="w-' + c.i + '" d="' + c.d + '"/>').join('') +
    '</g><g></g></svg><div id="wmz"><button id="wmp" aria-label="지도 크게">+</button><button id="wmm" aria-label="지도 작게">−</button><button id="wm0">전체</button></div><div id="wmt" hidden></div>';
  const svg = m.firstChild;
  const [land, dots] = svg.children;
  const tip = m.lastChild;
  const P = new Map();
  let W = 1;
  let H = 1;
  let s = 1;
  let raf = 0;
  let moved = 0;
  let pinch = 0;
  let from = null;
  const near = (px, py, r) => {
    let b = null;
    let d = r * r;
    for (const e of dots.querySelectorAll('circle')) {
      const q = (e.getAttribute('cx') - px) ** 2 + (e.getAttribute('cy') - py) ** 2;
      if (q < d) {
        d = q;
        b = e.dataset.w;
      }
    }
    return b;
  };
  const clamp = () => {
    const k = s * mapView.k;
    const w = world.w * k;
    const g = world.h * k;
    mapView.x = w < W ? (W - w) / 2 : Math.min(0, Math.max(W - w, mapView.x));
    mapView.y = g < H ? (H - g) / 2 : Math.min(0, Math.max(H - g, mapView.y));
  };
  const paint = () => {
    raf = 0;
    clamp();
    const k = s * mapView.k;
    m.classList.toggle('zoomed', mapView.k > 1.01);
    land.setAttribute('transform', 'translate(' + mapView.x + ' ' + mapView.y + ') scale(' + k + ')');
    // 큰 도시부터 자리를 잡고, 겹치는 점과 이름은 확대했을 때 보여 줍니다.
    const lim = Math.log2((world.w * k) / 256) + 1.6;
    const S = [];
    const B = [];
    let o = '';
    const me = isPlaceId(currentId) && world.by.get(currentId);
    const A = me && me.d === undefined ? [me, ...world.sorted.filter((c) => c !== me)] : world.sorted;
    for (const c of A) {
      const on = currentId === 'wc-' + c.i;
      if (c.z > lim && !on) continue;
      const x = c.x * k + mapView.x;
      const y = c.y * k + mapView.y;
      if (
        x < -5 ||
        y < -5 ||
        x > W + 5 ||
        y > H + 5 ||
        S.some((q) => Math.abs(q[0] - x) < 15 && Math.abs(q[1] - y) < 15)
      )
        continue;
      S.push([x, y, c, on]);
      if (S.length > 140) break;
    }
    for (const [x, y, c, on] of S) {
      const w = c.n.length * 12.5 + 4;
      let t = '';
      if (mapView.k > 1.3 || on)
        for (const l of [false, true]) {
          const X0 = l ? x - w - 9 : x + 9;
          if (
            X0 < 0 ||
            X0 + w > W ||
            (S.some((p) => p[2] !== c && p[0] > X0 - 6 && p[0] < X0 + w + 6 && Math.abs(p[1] - y) < 14) &&
              !(on && l)) ||
            B.some((b) => X0 < b[2] && X0 + w > b[0] && y - 9 < b[3] && y + 9 > b[1])
          )
            continue;
          B.push([X0, y - 9, X0 + w, y + 9]);
          t =
            '<text x="' +
            (l ? x - 9 : x + 9) +
            '" y="' +
            (y + 4.5) +
            '"' +
            (l ? ' text-anchor="end"' : '') +
            '>' +
            escapeHtml(c.n) +
            '</text>';
          break;
        }
      o +=
        '<circle data-w="wc-' +
        c.i +
        '" class="' +
        (c.k ? 'cap ' : '') +
        (on ? 'on' : '') +
        '" cx="' +
        x +
        '" cy="' +
        y +
        '" r="' +
        (on ? 7 : 5) +
        '"/>' +
        t;
    }
    dots.innerHTML = o;
  };
  const ask = () => {
    raf ||= requestAnimationFrame(paint);
  };
  const zoom = (f, px = W / 2, py = H / 2) => {
    const k = Math.min(60, Math.max(1, mapView.k * f));
    f = k / mapView.k;
    mapView = { k, x: px - (px - mapView.x) * f, y: py - (py - mapView.y) * f };
    ask();
  };
  const at = (e) => {
    const b = svg.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  };
  const hit = (e, r) => {
    const [x, y] = at(e);
    return near(x, y, r) || document.elementFromPoint(e.clientX, e.clientY)?.closest?.('#wm path')?.dataset.w;
  };
  const hover = (id) => {
    for (const p of land.querySelectorAll('.hv')) p.classList.remove('hv');
    const t = id && world.by.get(id);
    tip.hidden = !t;
    if (!t) return;
    tip.textContent = t.d === undefined ? countryOf(t).n + ' ' + t.n : t.n;
    if (t.d !== undefined) land.querySelector('[data-w="' + id + '"]').classList.add('hv');
  };
  svg.onpointerdown = (e) => {
    if (e.button) return;
    P.set(e.pointerId, at(e));
    if (P.size === 1) {
      moved = 0;
      from = at(e);
    } else moved = 99;
    pinch = 0;
  };
  svg.onpointermove = (e) => {
    const o = P.get(e.pointerId);
    const n = at(e);
    if (!o) {
      if (e.pointerType === 'mouse') hover(hit(e, 11));
      return;
    }
    if (P.size === 1) {
      if (Math.hypot(n[0] - from[0], n[1] - from[1]) > 6 || moved) {
        if (!moved)
          try {
            svg.setPointerCapture(e.pointerId);
          } catch {}
        moved = Math.max(moved, 7);
        mapView.x += n[0] - o[0];
        mapView.y += n[1] - o[1];
        P.set(e.pointerId, n);
        ask();
      }
      return;
    }
    P.set(e.pointerId, n);
    const [a, b] = [...P.values()];
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch) zoom(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    pinch = d;
  };
  svg.onpointerup = (e) => {
    const had = P.delete(e.pointerId);
    pinch = 0;
    if (!had || moved || P.size) return;
    const id = hit(e, e.pointerType === 'mouse' ? 11 : 20);
    if (id) goTo(id);
  };
  svg.onpointercancel = (e) => {
    P.delete(e.pointerId);
    pinch = 0;
    moved = 99;
  };
  svg.onpointerleave = (e) => {
    if (e.pointerType === 'mouse' && !P.size) hover('');
  };
  // 확대하지 않은 지도 위에서는 두 손가락만 막아, 휴대폰에서 화면을 위아래로 넘길 수 있게 둡니다.
  svg.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1 && e.cancelable) e.preventDefault();
    },
    { passive: false },
  );
  svg.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const [x, y] = at(e);
      zoom(Math.exp(-Math.max(-120, Math.min(120, e.deltaMode ? e.deltaY * 30 : e.deltaY)) * 0.0025), x, y);
    },
    { passive: false },
  );
  m.querySelector('#wmp').onclick = () => zoom(1.7);
  m.querySelector('#wmm').onclick = () => zoom(1 / 1.7);
  m.querySelector('#wm0').onclick = () => {
    mapView = { k: 1, x: 0, y: 0 };
    ask();
  };
  world.sorted = [...world.cities].sort((a, b) => a.z - b.z);
  m.fit = (b, max = 22) => {
    if (!W || !H) return;
    const k = Math.max(
      1,
      Math.min(max, 0.8 * Math.min(W / ((b[2] - b[0] || 1) * s), H / ((b[3] - b[1] || 1) * s))),
    );
    mapView = { k, x: W / 2 - ((b[0] + b[2]) / 2) * s * k, y: H / 2 - ((b[1] + b[3]) / 2) * s * k };
    ask();
  };
  m.mark = () => {
    for (const p of land.querySelectorAll('.on')) p.classList.remove('on');
    const t = isPlaceId(currentId) && world.by.get(currentId);
    if (t) land.querySelector('[data-w="w-' + countryOf(t).i + '"]').classList.add('on');
    ask();
  };
  m.look = (id) => {
    const t = world.by.get(id);
    if (!t) return;
    m.mark();
    t.d === undefined ? m.fit([t.x - 14, t.y - 9, t.x + 14, t.y + 9]) : m.fit(t.b);
  };
  new ResizeObserver(() => {
    const w = m.clientWidth;
    const g = m.clientHeight;
    if (!w || !g || (w === W && g === H)) return;
    const cx = (W / 2 - mapView.x) / (s * mapView.k);
    const cy = (H / 2 - mapView.y) / (s * mapView.k);
    const first = W === 1;
    W = w;
    H = g;
    s = Math.min(W / world.w, H / world.h);
    if (!first) {
      mapView.x = W / 2 - cx * s * mapView.k;
      mapView.y = H / 2 - cy * s * mapView.k;
    }
    if (m.todo) {
      const f = m.todo;
      m.todo = null;
      f();
    }
    ask();
  }).observe(m);
  // 화면에 붙기 전에는 크기를 모르므로, 크기를 알게 된 뒤에 움직입니다.
  m.when = (f) => {
    if (m.isConnected && m.clientWidth && m.clientWidth === W) f();
    else m.todo = f;
  };
  return m;
}

// 나라나 도시 한 줄.
const placeRowHtml = (id, n, d) =>
  '<div class="r ' +
  (currentId === id ? 'on' : '') +
  '" data-o="' +
  id +
  '"><div class="x"><button>' +
  escapeHtml(n) +
  '</button><small>' +
  escapeHtml(d) +
  '</small></div></div>';

// 나라와 도시 목록.
function drawMapList() {
  $('more').hidden = true;
  drawSelectBar();
  const list = $('list');
  if (!world) {
    $('when').textContent = '지도를 불러오고 있어요.';
    list.innerHTML = '';
    loadWorld().then(
      () => {
        if (currentTab === 'wm') drawMapList();
      },
      (e) => {
        if (currentTab === 'wm') $('when').textContent = '지도를 불러오지 못했어요. ' + errorText(e);
      },
    );
    return;
  }
  $('when').textContent = '나라나 도시를 누르면 날씨와 뉴스를 볼 수 있어요.';
  const Q = searchText.replace(/\s/g, '');
  const has = (t) => (t.n + '|' + t.e).toLowerCase().replace(/\s/g, '').includes(Q);
  const byN = (a, b) => a.n.localeCompare(b.n, 'ko');
  const C = (c) =>
    placeRowHtml('w-' + c.i, c.n, capitalOf(c).n === c.n ? c.e : '대표 도시 ' + capitalOf(c).n);
  const R = (t) => placeRowHtml('wc-' + t.i, t.n, countryOf(t).n);
  const html = Q
    ? world.countries.filter(has).sort(byN).map(C).join('') +
      world.cities
        .filter((t) => has(t) && countryOf(t).n !== t.n)
        .sort((a, b) => a.z - b.z)
        .slice(0, 40)
        .map(R)
        .join('')
    : mapRegion === 'kr'
      ? C(world.by.get('w-KR')) +
        world.cities
          .filter((t) => t.c === 'KR')
          .map(R)
          .join('')
      : world.countries
          .filter((c) => c.g === mapRegion)
          .sort(byN)
          .map(C)
          .join('');
  list.innerHTML =
    (isWide() ? '' : '<div id="wmh"></div>') +
    (html || '<p class="hd">찾는 곳이 없어요. 나라나 도시 이름을 넣어 보세요.</p>');
  if (!isWide()) {
    $('wmh').append(createMap());
    mapElement.when(() => mapElement.mark());
  }
}

// 날씨 아이콘 그림(SVG 경로).
const WEATHER_ICONS = {
  sun: 'M12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600L19 19M5 19l1.400-1.400M17.600 6.400L19 5',
  moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z',
  part: 'M8 4v1.500M3 9h1.500M4.500 5.500l1 1M11.500 5.500l-1 1M5.500 11A3 3 0 1 1 11 8.500M8 19h9a4 4 0 0 0 .3-8A5.500 5.500 0 0 0 7 12.200 3.500 3.500 0 0 0 8 19z',
  cloud: 'M7 18h10a4 4 0 0 0 .4-8A6 6 0 0 0 6 11.200 3.500 3.500 0 0 0 7 18z',
  fog: 'M7 13h10a4 4 0 0 0 .4-8A6 6 0 0 0 6 6.200 3.500 3.500 0 0 0 7 13zM4 17h16M7 21h10',
  rain: 'M7 14h10a4 4 0 0 0 .4-8A6 6 0 0 0 6 7.200 3.500 3.500 0 0 0 7 14zM8 17l-1 4M12.500 17l-1 4M17 17l-1 4',
  snow: 'M7 14h10a4 4 0 0 0 .4-8A6 6 0 0 0 6 7.200 3.500 3.500 0 0 0 7 14zM8 18v.01M12 18v.01M16 18v.01M10 21v.01M14 21v.01',
  storm: 'M7 14h10a4 4 0 0 0 .4-8A6 6 0 0 0 6 7.200 3.500 3.500 0 0 0 7 14zM13 13l-3 4.500h4L11 22',
};

// 날씨 번호를 아이콘 이름과 한국어로 바꿉니다.
const weatherName = (c, day = true) =>
  c === 0
    ? [day ? 'sun' : 'moon', '맑음']
    : c <= 2
      ? [day ? 'part' : 'cloud', c === 1 ? '대체로 맑음' : '구름 조금']
      : c === 3
        ? ['cloud', '흐림']
        : c <= 48
          ? ['fog', '안개']
          : c <= 57
            ? ['rain', '이슬비']
            : c <= 67
              ? ['rain', c === 66 || c === 67 ? '어는 비' : c === 65 ? '강한 비' : '비']
              : c <= 77
                ? ['snow', c === 75 ? '많은 눈' : '눈']
                : c <= 82
                  ? ['rain', '소나기']
                  : c <= 86
                    ? ['snow', '눈 소나기']
                    : ['storm', '천둥 번개'];

// 날씨 아이콘 HTML.
const weatherIconHtml = (k) =>
  '<svg class="wi" viewBox="0 0 24 24" aria-hidden="true"><path d="' + WEATHER_ICONS[k] + '"/></svg>';

// 숫자를 반올림합니다. 값이 없으면 줄표를 씁니다.
const roundNumber = (n) => (n == null ? '–' : Math.round(n) === 0 ? 0 : Math.round(n));

// 현재 날씨와 며칠 예보 상자.
function weatherHtml(w) {
  const [k, t] = weatherName(w.code, w.day);
  const [, mo, d, hh, mm] = w.time.match(/-(\d+)-(\d+)T(\d+):(\d+)/).map(Number);
  return (
    weatherIconHtml(k) +
    '<div><h2 style="font-size:17px">' +
    escapeHtml(w.city) +
    ' 날씨</h2><div class="tm">' +
    roundNumber(w.temp) +
    '°<small>' +
    t +
    '</small></div><p>체감 ' +
    roundNumber(w.feel) +
    '°, 습도 ' +
    roundNumber(w.hum) +
    '%, 바람 초속 ' +
    roundNumber(w.wind) +
    'm' +
    (w.rain > 0 ? ', 강수 ' + w.rain + 'mm' : '') +
    '</p><p>현지 시각 ' +
    mo +
    '월 ' +
    d +
    '일 ' +
    (hh < 12 ? '오전 ' : '오후 ') +
    (hh % 12 || 12) +
    '시' +
    (mm ? ' ' + mm + '분' : '') +
    ' 기준</p></div><div class="wd">' +
    w.days
      .map((d, i) => {
        const [k, t] = weatherName(d.code);
        return (
          '<div><b>' +
          (i
            ? new Date(d.date + 'T00:00').toLocaleDateString('ko-KR', { weekday: 'short', day: 'numeric' })
            : '오늘') +
          '</b>' +
          weatherIconHtml(k) +
          '<span>' +
          t +
          '</span><b>' +
          roundNumber(d.max) +
          '° <span style="font-weight:500">' +
          roundNumber(d.min) +
          '°</span></b><small>' +
          (d.pop == null ? '' : '강수 ' + d.pop + '%') +
          '</small></div>'
        );
      })
      .join('') +
    '</div>'
  );
}

// 보관한 자료가 아직 새것이면 돌려줍니다.
const getFresh = (m, k, ms) => {
  const o = m.get(k);
  return o && Date.now() - o.at < ms ? o.d : null;
};

// 오른쪽에 지역의 날씨와 뉴스를 엽니다.
async function openPlace(id) {
  const old = !!$('page').querySelector('#wmc');
  if (!old)
    $('page').innerHTML =
      '<div id="wmh"></div><div id="wmc"><p class="meta">지도를 불러오고 있어요.</p></div>';
  try {
    await loadWorld();
  } catch (e) {
    if (currentId === id) $('wmc').innerHTML = '<p class="err">' + escapeHtml(errorText(e)) + '</p>';
    return;
  }
  if (currentId !== id || !$('wmc')) return;
  if (isWide() && !$('page').contains(mapElement)) $('page').querySelector('#wmh').append(createMap());
  const t = world.by.get(id);
  if (mapElement) mapElement.when(() => (t ? mapElement.look(id) : mapElement.mark()));
  if (!t) {
    $('wmc').innerHTML =
      id === 'wm'
        ? '<h1 style="margin-top:24px">지도에서 궁금한 곳을 눌러 보세요</h1><p class="meta">그곳의 날씨와 최근 7일 뉴스를 보여 드려요. 마우스 휠이나 + 버튼으로 확대하면 더 많은 도시가 나와요. 빨간 점은 대표 도시예요.</p>'
        : '<h1>찾는 곳이 없어요</h1>';
    return;
  }
  const c = countryOf(t);
  const whole = t === c;
  const list = world.cities
    .filter((x) => x.c === c.i && x !== t && !(whole && x.n === c.n))
    .slice(0, whole && c.i === 'KR' ? 28 : 12);
  $('wmc').innerHTML =
    '<span class="tag" style="margin-top:22px">' +
    (whole ? MAP_REGIONS.find((g) => g[0] === c.g)[1] : escapeHtml(c.n)) +
    '</span><h1>' +
    escapeHtml(t.n) +
    '</h1><div id="wmw" class="wx" aria-live="polite"><p>날씨를 가져오고 있어요.</p></div><p class="tvn">날씨 제공: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></p><div class="wc">' +
    (whole ? '' : '<button data-w="w-' + c.i + '">' + escapeHtml(c.n) + ' 전체</button>') +
    list.map((x) => '<button data-w="wc-' + x.i + '">' + escapeHtml(x.n) + '</button>').join('') +
    '</div><div id="wmn" class="rel"><h2>' +
    escapeHtml(t.n) +
    ' 뉴스</h2><div class="seg" role="group" aria-label="언론 고르기"><button data-wl="ko">한국 언론</button><button data-wl="en">해외 언론</button></div><div class="do"><button class="k" id="run" hidden>이 지역 뉴스 한 번에 요약하기</button></div><div id="sum" class="box" aria-live="polite" hidden></div><div id="wml" aria-live="polite"></div></div>';
  $('wmc').onclick = (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.w) goTo(b.dataset.w);
    else if (b?.dataset.wl) {
      mapNewsLang = b.dataset.wl;
      streamControl?.abort();
      $('sum').hidden = true;
      loadPlaceNews(id);
    }
  };
  loadPlaceNews(id, true);
  let w = getFresh(weatherCache, id, 15 * MINUTE);
  try {
    if (!w) {
      w = await getJson('/api/weather?id=' + id);
      weatherCache.set(id, { at: Date.now(), d: w });
    }
    if (currentId === id && $('wmw')) $('wmw').innerHTML = weatherHtml(w);
  } catch (e) {
    if (currentId === id && $('wmw'))
      $('wmw').innerHTML = '<p class="err">' + escapeHtml(errorText(e)) + '</p>';
  }
}

// 지역 뉴스를 가져옵니다. 한국 기사가 없으면 해외 기사를 찾습니다.
async function loadPlaceNews(id, auto1) {
  const lang = mapNewsLang;
  const key = id + lang;
  const ok = () => currentId === id && mapNewsLang === lang && $('wml');
  for (const b of $('wmn').querySelectorAll('[data-wl]'))
    b.setAttribute('aria-pressed', b.dataset.wl === lang);
  $('run').hidden = true;
  $('wml').innerHTML = '<p class="meta">뉴스를 찾고 있어요.</p>';
  try {
    let list = getFresh(placeNewsCache, key, 10 * MINUTE);
    if (!list) {
      list = rememberNews(await getJson('/api/place?id=' + id + '&lang=' + lang));
      placeNewsCache.set(key, { at: Date.now(), d: list });
    }
    if (!ok()) return;
    if (!list.length && auto1 && lang === 'ko') {
      const E = rememberNews(await getJson('/api/place?id=' + id + '&lang=en'));
      placeNewsCache.set(id + 'en', { at: Date.now(), d: E });
      if (!ok()) return;
      if (E.length) {
        for (const b of $('wmn').querySelectorAll('[data-wl]'))
          b.setAttribute('aria-pressed', b.dataset.wl === 'en');
        list = E;
      }
    }
    $('wml').innerHTML =
      (list === placeNewsCache.get(id + 'en')?.d && lang === 'ko'
        ? '<p class="meta">최근 7일 한국 언론 기사가 없어 해외 언론 기사를 보여 드려요.</p>'
        : '') +
      (list.map((x) => newsRowHtml(x)).join('') ||
        '<p class="meta">최근 7일 안에 나온 뉴스를 찾지 못했어요.</p>');
    removeBrokenImages($('wml'));
    $('run').hidden = !list.length;
    if (list.length)
      $('run').onclick = () =>
        streamAnswer(
          $('run'),
          $('sum'),
          '/api/summary',
          { ids: list.slice(0, 6).map((x) => x.id), level: explainLevel },
          '뉴스를 읽고 정리하고 있어요. 보통 10~40초 걸려요.',
        );
    translateTitles(list);
    if (!$('chat').hidden) drawContext();
  } catch (e) {
    if (ok()) $('wml').innerHTML = '<p class="err">' + escapeHtml(errorText(e)) + '</p>';
  }
}

let wasWide = isWide(); // 화면 폭이 바뀌었는지 비교하려고 남긴 값

addEventListener('resize', () => {
  if (isWide() === wasWide) return;
  wasWide = isWide();
  if (currentTab === 'wm') drawMapList();
  if (isPlaceId(currentId) && $('wmc')) openPlace(currentId);
  else if (isWide() && currentTab === 'wm' && !location.hash) autoOpen('wm');
});
