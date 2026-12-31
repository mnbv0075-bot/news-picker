// 세계 지도: 고른 나라나 도시의 날씨와 뉴스를 가져옵니다. 날씨는 Open-Meteo, 뉴스는 Bing 뉴스 검색
// 결과(부족하면 구글 뉴스)를 씁니다. 둘 다 키가 필요 없고, 개인적인 용도로만 씁니다.
import { readFile } from 'node:fs/promises';
import { PUBLIC_FOLDER } from '../common/paths.mjs';
import { safeDownload } from './fact-check.mjs';
import { MINUTE, HOUR } from '../common/time.mjs';

// 하루(1000분의 1초 단위)
const DAY = 864e5;

// 최근 7일 뉴스만 씁니다.
const KEEP_TIME = 7 * DAY;

// 지도 자료 파일의 내용
export const worldText = await readFile(new URL('world.json', PUBLIC_FOLDER), 'utf8');

// 지도 자료(나라와 도시)
const world = JSON.parse(worldText);

// 나라(코드로 찾기)
const countries = new Map(world.countries.map((c) => [c.i, c]));

// 도시(번호로 찾기)
const cities = new Map(world.cities.map((c) => [String(c.i), c]));

// 나라의 대표 도시를 찾습니다.
const capitalOf = (i) => world.cities.find((c) => c.c === i && c.k);

// id로 나라(w-KR)나 도시(wc-123)를 찾습니다.
function findPlace(id) {
  const m = /^(w|wc)-(\w{1,12})$/.exec(id || '');
  if (!m) return null;
  if (m[1] === 'w') {
    const c = countries.get(m[2]);
    return c ? { id, country: c, city: capitalOf(c.i), whole: true } : null;
  }
  const t = cities.get(m[2]);
  return t ? { id, country: countries.get(t.c), city: t, whole: false } : null;
}

// 다른 뜻으로도 쓰이는 나라 이름은 대표 도시 이름을 붙여서만 찾습니다. (인도: 보행로, 오만: 거만함, 이란: "~이란")
const VAGUE_NAMES = new Set([
  'IN',
  'OM',
  'GH',
  'ML',
  'TD',
  'SD',
  'GE',
  'GN',
  'IR',
  'TO',
  'PE',
  'CU',
  'JO',
  'TR',
  'NE',
  'NU',
  'BJ',
  'MO',
  'LA',
  'AI',
  'SM',
  'JE',
  'NR',
  'WS',
  'TG',
  'DM',
]);

// 뉴스에서 흔히 쓰는 짧은 나라 이름
const SHORT_NAMES = { KR: '한국', GB: '영국', US: '미국' };

// 같은 곳을 여러 번 눌러도 바깥 서버에는 가끔만 묻습니다.
export function memo(ms, fn, max = 300) {
  const m = new Map();
  return (k, ...a) => {
    const o = m.get(k);
    if (o && Date.now() - o.at < ms) return o.p;
    const p = fn(k, ...a);
    m.delete(k);
    m.set(k, { at: Date.now(), p });
    if (m.size > max) m.delete(m.keys().next().value);
    p.catch(() => {
      if (m.get(k)?.p === p) m.delete(k);
    });
    return p;
  };
}

// 날씨를 가져옵니다. 15분 동안은 같은 답을 씁니다.
export const weather = memo(15 * MINUTE, async (id) => {
  const p = findPlace(id);
  if (!p) throw new Error('없는 곳입니다.');
  const { text } = await safeDownload(
    `https://api.open-meteo.com/v1/forecast?latitude=${p.city.a}&longitude=${p.city.o}&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,wind_speed_10m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&wind_speed_unit=ms&timezone=auto&forecast_days=6`,
  );
  const d = JSON.parse(text);
  const c = d.current;
  const y = d.daily;
  if (typeof c?.temperature_2m !== 'number') throw new Error('날씨 자료 형식 오류');
  return {
    city: p.city.n,
    zone: d.timezone,
    time: c.time,
    temp: c.temperature_2m,
    feel: c.apparent_temperature,
    hum: c.relative_humidity_2m,
    rain: c.precipitation,
    wind: c.wind_speed_10m,
    code: c.weather_code,
    day: !!c.is_day,
    days: y.time.map((t, i) => ({
      date: t,
      code: y.weather_code[i],
      max: y.temperature_2m_max[i],
      min: y.temperature_2m_min[i],
      pop: y.precipitation_probability_max[i],
    })),
  };
});

// tools: { items, xml, plain, hash }
export function makePlaces({ items, xml, plain, hash }) {
  const s = (x) => (x == null ? '' : typeof x === 'object' ? String(x['#text'] ?? '') : String(x));
  const rss = async (url) => {
    const c = xml.parse((await safeDownload(url)).text)?.rss?.channel?.item;
    return c == null ? [] : Array.isArray(c) ? c : [c];
  };
  async function bing(q, en) {
    return (
      await rss(
        `https://www.bing.com/news/search?format=rss&${en ? 'setlang=en&cc=US' : 'setlang=ko&cc=KR'}&qft=${encodeURIComponent('interval="8"')}&q=${encodeURIComponent(q)}`,
      )
    )
      .map((x) => {
        let url = s(x.link);
        try {
          url = new URL(url).searchParams.get('url') || url;
        } catch {
          return null;
        }
        const pic = s(x['News:Image']).replace(/^http:/, 'https:');
        return {
          url,
          name: plain(x['News:Source']),
          title: plain(x.title),
          desc: plain(x.description),
          time: Date.parse(s(x.pubDate)),
          image: /^https:\/\/www\.bing\.com\/th\?/.test(pic) ? pic + '&w=700&h=400&c=14' : '',
        };
      })
      .filter(Boolean);
  }
  async function google(q, en) {
    return (
      await rss(
        `https://news.google.com/rss/search?${en ? 'hl=en-US&gl=US&ceid=US:en' : 'hl=ko&gl=KR&ceid=KR:ko'}&q=${encodeURIComponent(q + ' when:7d')}`,
      )
    )
      .slice(0, 20)
      .map((x) => {
        const name = plain(x.source);
        const t = plain(x.title);
        return {
          url: s(x.link),
          name,
          title: name && t.endsWith(' - ' + name) ? t.slice(0, -name.length - 3) : t,
          desc: '',
          time: Date.parse(s(x.pubDate)),
          image: '',
        };
      });
  }
  const news = memo(10 * MINUTE, async (key) => {
    const [id, lang] = key.split('|');
    const en = lang === 'en';
    const p = findPlace(id);
    const c = p.country;
    const t = p.city;
    const nation = en ? c.e : SHORT_NAMES[c.i] || c.n;
    const town = en ? t.e || t.n : t.n;
    const vague = VAGUE_NAMES.has(c.i);
    const Q = p.whole
      ? vague
        ? [nation + ' ' + town]
        : [nation, nation + ' ' + town]
      : c.i === 'KR'
        ? [t.q || t.n, (t.q || t.n) + (t.i > 26 ? ' 날씨' : '시')]
        : [nation + ' ' + town, ...(town.length > 2 && town !== nation ? [town] : [])];
    const got = await Promise.allSettled([...new Set(Q)].map((q) => bing(q, en)));
    let list = got.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
    let down = got.every((r) => r.status === 'rejected');
    // 이름이 제목이나 소개글에 나오는 기사만 남깁니다.
    const want = (p.whole ? [nation, town, c.n] : [town, t.n]).filter(Boolean).map((w) => w.toLowerCase());
    const seen = new Set();
    const now = Date.now();
    const pick = (A) =>
      A.filter((x) => {
        const both = (x.title + ' ' + x.desc).toLowerCase();
        const k = x.title
          .replace(/[^0-9a-z가-힣]/gi, '')
          .toLowerCase()
          .slice(0, 40);
        if (
          !/^https:\/\//.test(x.url) ||
          /^https:\/\/([\w-]+\.)*(x|twitter|facebook|instagram|tiktok|reddit|youtube|threads)\.(com|net)\//.test(
            x.url,
          ) ||
          !x.title ||
          !(x.time > now - KEEP_TIME && x.time < now + HOUR) ||
          !want.some((w) => both.includes(w)) ||
          (!en && !/[가-힣]/.test(x.title)) ||
          seen.has(k)
        )
          return false;
        return seen.add(k);
      });
    let out = pick(list);
    if (out.length < 5)
      try {
        out.push(...pick(await google(Q[0], en)));
        down = false;
      } catch (e) {
        if (down) throw e;
      }
    // 제목에 이름이 나온 기사를 먼저, 그 안에서는 새 기사를 먼저 보여 줍니다.
    const top = (x) => (want.some((w) => x.title.toLowerCase().includes(w)) ? 1 : 0);
    return out
      .sort((a, b) => top(b) - top(a) || b.time - a.time)
      .slice(0, 24)
      .map((x) => ({
        id: hash(x.url),
        type: 'article',
        source: 'place',
        name: (x.name || new URL(x.url).hostname.replace(/^www\./, '')).slice(0, 40),
        region: en ? 'world' : 'kr',
        title: x.title.slice(0, 300),
        desc: x.desc.slice(0, 600),
        url: x.url,
        image: x.image,
        time: x.time,
        place: id,
      }));
  });
  return {
    bing,
    async news(id, lang) {
      if (!findPlace(id)) throw new Error('없는 곳입니다.');
      const list = await news(id + '|' + (lang === 'en' ? 'en' : 'ko'));
      // 이미 다른 메뉴에 있는 기사는 그대로 쓰고, 없으면 요약과 저장에 쓸 수 있게 등록합니다.
      return list.map((x) => {
        if (!items.has(x.id)) items.set(x.id, x);
        return { ...items.get(x.id), place: id };
      });
    },
  };
}
