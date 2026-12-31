// 세계 지도 자료(public/world.json)를 만듭니다. 평소에는 실행할 필요가 없습니다.
// 자료: Natural Earth(퍼블릭 도메인). 사용법: node tools/make-world.mjs <나라.json> <도시.json>
import { readFileSync, writeFileSync } from 'node:fs';
const [land, town] = process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, 'utf8')).features);
const W = 1000,
  TOP = 83.7,
  LOW = -57;
const my = (lat) => (1.25 * Math.log(Math.tan(Math.PI / 4 + (0.4 * lat * Math.PI) / 180)) * 180) / Math.PI;
const S = W / 360,
  r1 = (n) => Math.round(n * 10) / 10;
const X = (lon) => r1((lon + 180) * S),
  Y = (lat) => r1((my(TOP) - my(Math.max(LOW, Math.min(TOP, lat)))) * S);
const ko = new Intl.DisplayNames('ko', { type: 'region' });
const NAME = {
  KR: '대한민국',
  KP: '북한',
  CD: '콩고민주공화국',
  CG: '콩고공화국',
  PS: '팔레스타인',
  HK: '홍콩',
  MO: '마카오',
  MM: '미얀마',
  XS: '소말릴란드',
  XN: '북키프로스',
};
const GROUP = {
  Asia: 'as',
  Europe: 'eu',
  Africa: 'af',
  Oceania: 'oc',
  'North America': 'am',
  'South America': 'am',
};
const code = (p) =>
  /^[A-Z]{2}$/.test(p.ISO_A2_EH) ? p.ISO_A2_EH : { Somaliland: 'XS', 'N. Cyprus': 'XN' }[p.NAME];
const countries = [];
for (const { properties: p, geometry: g } of land) {
  const i = code(p);
  if (!i || i === 'AQ' || countries.some((c) => c.i === i)) continue;
  let d = '',
    big = 0,
    box = null;
  for (const poly of g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
    poly.forEach((ring, n) => {
      const P = [];
      for (const [a, b] of ring) {
        const q = [X(a), Y(b)],
          l = P.at(-1);
        if (!l || l[0] !== q[0] || l[1] !== q[1]) P.push(q);
      }
      if (P.length < 4) return;
      let px = 0,
        py = 0;
      d +=
        P.map(([a, b], k) => {
          const s = (k ? 'l' : 'M') + r1(a - px) + ' ' + r1(b - py);
          px = a;
          py = b;
          return s;
        }).join('') + 'z';
      const xs = P.map((q) => q[0]),
        ys = P.map((q) => q[1]),
        B = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
        A = (B[2] - B[0]) * (B[3] - B[1]);
      if (!n && A > big) {
        big = A;
        box = B;
      }
    });
  const x = X(p.LABEL_X),
    y = Y(p.LABEL_Y);
  countries.push({
    i,
    n:
      NAME[i] ||
      ko
        .of(i)
        .replace(/\(.*?\)/g, '')
        .trim(),
    e: p.NAME_LONG,
    g:
      GROUP[p.CONTINENT] ||
      { RU: 'eu' }[i] ||
      (p.REGION_UN === 'Africa'
        ? 'af'
        : p.REGION_UN === 'Asia'
          ? 'as'
          : p.REGION_UN === 'Americas'
            ? 'am'
            : 'oc'),
    b: box || [x - 1, y - 1, x + 1, y + 1],
    d,
  });
}
// 한국은 시도와 주요 도시를 직접 적습니다. [이름, 위도, 경도, 처음 보이는 크기, 검색에 덧붙일 말]
const KOREA = [
  ['서울', 37.567, 126.978, 1.5],
  ['부산', 35.18, 129.075, 3.6],
  ['대구', 35.871, 128.601, 4.4],
  ['인천', 37.456, 126.705, 5.2],
  ['광주', 35.16, 126.853, 4.6, '광주광역시'],
  ['대전', 36.35, 127.385, 4.5, '대전시'],
  ['울산', 35.539, 129.311, 5.4],
  ['세종', 36.48, 127.289, 5.6, '세종시'],
  ['수원', 37.264, 127.029, 5.9],
  ['춘천', 37.881, 127.73, 5.3],
  ['청주', 36.642, 127.489, 6],
  ['천안', 36.815, 127.114, 6],
  ['전주', 35.824, 127.148, 5.3],
  ['목포', 34.812, 126.392, 5.6],
  ['포항', 36.019, 129.343, 5.5],
  ['창원', 35.228, 128.681, 5.7],
  ['제주', 33.5, 126.531, 4.2],
  ['강릉', 37.752, 128.876, 5],
  ['여수', 34.76, 127.662, 5.7],
  ['안동', 36.568, 128.73, 5.7],
  ['속초', 38.207, 128.592, 6],
  ['경주', 35.856, 129.225, 6.2],
  ['원주', 37.342, 127.92, 6],
  ['성남', 37.42, 127.127, 6.3],
  ['고양', 37.658, 126.832, 6.3, '고양시'],
  ['용인', 37.241, 127.178, 6.4],
  ['울릉도', 37.484, 130.906, 5.2],
  ['독도', 37.241, 131.866, 5.4],
];
const cities = KOREA.map(([n, a, o, z, q], k) => ({
  i: k + 1,
  n,
  e: '',
  c: 'KR',
  x: X(o),
  y: Y(a),
  a,
  o,
  z,
  ...(k ? {} : { k: 1 }),
  ...(q && { q }),
}));
const has = new Set(countries.map((c) => c.i)),
  by = new Map();
const EN = { Somaliland: 'XS' };
// 자료가 오래됐거나 대표 도시가 어긋난 곳을 바로잡습니다.
const MAIN = {
  ZA: 'Pretoria',
  TZ: 'Dodoma',
  CI: 'Yamoussoukro',
  BJ: 'Porto-Novo',
  MM: 'Naypyidaw',
  BI: 'Gitega',
  PS: 'Ramallah',
};
const CITY = {
  누르술탄: '아스타나',
  키예프: '키이우',
  '브뤼셀 시': '브뤼셀',
  '워싱턴 D.C.': '워싱턴',
  평양직할시: '평양',
};
const city = (p, c) => {
  let n = (p.NAME_KO || p.NAME).replace(/\s*\(.*?\)/g, '').trim();
  if (/^(CN|JP|TW|KP)$/.test(c)) n = n.replace(/^(.{2,})[시도]$/, '$1');
  return CITY[n] || n;
};
for (const { properties: p } of town) {
  const c = has.has(p.ISO_A2)
    ? p.ISO_A2
    : EN[p.ADM0NAME] || (p.ADM0NAME === 'Kosovo' ? 'XK' : p.ADM0NAME === 'Northern Cyprus' ? 'XN' : '');
  if (!c || c === 'KR' || !has.has(c)) continue;
  (by.get(c) || by.set(c, []).get(c)).push(p);
}
for (const [c, L] of by) {
  const cap = (p) =>
    MAIN[c] && [p.NAME, p.NAMEASCII, p.NAME_EN].includes(MAIN[c])
      ? 2
      : /^Admin-0 capital$/.test(p.FEATURECLA)
        ? 1
        : 0;
  if (MAIN[c] && !L.some((p) => cap(p) === 2)) console.log('대표 도시 없음', c);
  L.sort((a, b) => cap(b) - cap(a) || a.SCALERANK - b.SCALERANK || b.POP_MAX - a.POP_MAX);
  L.filter((p, n) => n < 4 || (n < 40 && p.SCALERANK <= 4 && p.POP_MAX > 250000)).forEach((p, n) =>
    cities.push({
      i: p.NE_ID,
      n: city(p, c),
      e: p.NAME_EN || p.NAME,
      c,
      x: X(p.LONGITUDE),
      y: Y(p.LATITUDE),
      a: +p.LATITUDE.toFixed(3),
      o: +p.LONGITUDE.toFixed(3),
      z: p.MIN_ZOOM,
      ...(!n && { k: 1 }),
    }),
  );
}
// 도시 자료가 없는 작은 곳은 나라의 가운데를 씁니다.
for (const c of countries)
  if (!cities.some((t) => t.c === c.i)) {
    const p = land.find((f) => code(f.properties) === c.i).properties;
    cities.push({
      i: 100 + countries.indexOf(c),
      n: c.n,
      e: c.e,
      c: c.i,
      x: X(p.LABEL_X),
      y: Y(p.LABEL_Y),
      a: +p.LABEL_Y.toFixed(3),
      o: +p.LABEL_X.toFixed(3),
      z: 5,
      k: 1,
    });
  }
const out = JSON.stringify({ w: W, h: Math.ceil(Y(LOW)), countries, cities });
writeFileSync(new URL('../public/world.json', import.meta.url), out);
console.log('나라', countries.length, '도시', cities.length, '크기', out.length);
console.log(countries.map((c) => c.n).join(' '));
console.log(
  cities
    .filter((c) => c.k)
    .map((c) => c.c + c.n)
    .join(' '),
);
console.log(
  '한글 없음',
  cities.filter((c) => !/[가-힣]/.test(c.n)).length,
  '중복 id',
  cities.length - new Set(cities.map((c) => c.i)).size,
);
