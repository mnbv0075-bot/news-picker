// 인기 검색어: 구글 트렌드가 공개하는 급상승 검색어(RSS)를 순위로 보여 주고, 검색어마다 관련 뉴스를 모읍니다.
// 검색 횟수는 구글이 어림한 값입니다.
import { safeDownload } from './fact-check.mjs';
import { memo } from './world-map.mjs';
import { MINUTE, HOUR } from '../common/time.mjs';

// 순위를 볼 수 있는 나라
const COUNTRIES = ['KR', 'US', 'JP', 'GB'];

// 하루(1000분의 1초 단위)
const DAY = 864e5;

// 값이 하나뿐이거나 없어도 언제나 목록으로 바꿉니다.
const toList = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);

// 많이 검색한 순서로, 같으면 더 최근에 오르기 시작한 것을 먼저 둡니다.
const sortByHits = (list) => [...list].sort((a, b) => b.hits - a.hits || b.time - a.time);

// tools: { items, xml, plain, hash, bing, start, keep }
// 구글은 한 번에 10개만 줍니다. 순위에서 내려간 검색어는 24시간 동안 기억해 11~20위로 보여 줍니다.
export function makeTrends({ items, xml, plain, hash, bing, start, keep }) {
  const past = new Map();
  const seen24 = new Map(
    Object.entries(start || {}).map(([g, list]) => [g, new Map(list.map((x) => [x.id, x]))]),
  );
  const item = (x, key, geo) => ({
    id: hash(x.url),
    type: 'article',
    source: 'place',
    name: (x.name || new URL(x.url).hostname.replace(/^www\./, '')).slice(0, 40),
    region: geo === 'KR' ? 'kr' : 'world',
    title: x.title.slice(0, 300),
    desc: (x.desc || '').slice(0, 600),
    url: x.url,
    image: x.image || '',
    time: x.time,
    place: key,
  });
  const add = (list) =>
    list.map((x) => {
      if (!items.has(x.id)) items.set(x.id, x);
      return { ...items.get(x.id), place: x.place };
    });
  const load = memo(3 * MINUTE, async (geo) => {
    const raw = toList(
      xml.parse((await safeDownload('https://trends.google.com/trending/rss?geo=' + geo)).text)?.rss?.channel
        ?.item,
    );
    const list = sortByHits(
      raw
        .map((x) => {
          const q = plain(x.title).slice(0, 80);
          const time = Date.parse(x.pubDate) || Date.now();
          const key = 'k|' + geo + '|' + q;
          const news = toList(x['ht:news_item'])
            .map((n) => ({
              url: String(n['ht:news_item_url'] || ''),
              title: plain(n['ht:news_item_title']),
              name: plain(n['ht:news_item_source']),
              image: /^https:/.test(n['ht:news_item_picture'] || '') ? n['ht:news_item_picture'] : '',
              time,
            }))
            .filter((n) => /^https?:\/\//.test(n.url) && n.title)
            .map((n) => ({ ...item(n, key, geo), noTime: true }));
          return {
            id: 'q' + geo + hash(q),
            key,
            q,
            hits: parseInt(String(x['ht:approx_traffic'] || '').replace(/\D/g, ''), 10) || 0,
            time,
            news,
          };
        })
        .filter((x) => x.q),
    );
    if (!list.length) throw new Error('인기 검색어 자료가 비었습니다.');
    // 순위가 바뀌었을 때만 바로 앞 순위와 견줍니다.
    const o = past.get(geo);
    const now = list.map((x) => x.id);
    const same = o && String(o.now) === String(now);
    const before = same ? o.before : o?.now;
    past.set(geo, { now, before });
    const all = seen24.get(geo) || new Map();
    const size = all.size;
    for (const x of list) all.set(x.id, x);
    for (const [k, x] of all) if (x.time < Date.now() - DAY) all.delete(k);
    seen24.set(geo, all);
    if (!same || size !== all.size)
      keep?.(Object.fromEntries([...seen24].map(([g, m]) => [g, [...m.values()]])));
    const old = sortByHits([...all.values()].filter((x) => !now.includes(x.id)))
      .slice(0, 10)
      .map((x) => ({ ...x, move: null }));
    return {
      at: Date.now(),
      geo,
      old,
      list: list.map((x, i) => ({
        ...x,
        move: !before ? null : before.includes(x.id) ? before.indexOf(x.id) - i : 'new',
      })),
    };
  });
  const more = memo(10 * MINUTE, async (key) => {
    const [, geo, q] = key.split('|');
    const en = geo !== 'KR';
    const t = await load(geo).then(
      (d) => [...d.list, ...d.old].find((x) => x.key === key),
      () => null,
    );
    const W = q
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 1);
    const now = Date.now();
    const B = (
      await bing(q, en).catch((e) => {
        if (!t?.news.length) throw e;
        return [];
      })
    )
      .filter(
        (x) =>
          /^https:\/\//.test(x.url) &&
          x.title &&
          x.time > now - 7 * DAY &&
          x.time < now + HOUR &&
          (en || /[가-힣]/.test(x.title)) &&
          !/^https:\/\/([\w-]+\.)*(x|twitter|facebook|instagram|tiktok|reddit|youtube|threads)\.(com|net)\//.test(
            x.url,
          ) &&
          (W.length ? W : [q.toLowerCase()]).every((w) => (x.title + ' ' + x.desc).toLowerCase().includes(w)),
      )
      .sort((a, b) => b.time - a.time)
      .map((x) => item(x, key, geo));
    const seen = new Set();
    return [...(t?.news || []), ...B]
      .filter((x) => {
        const k = x.title
          .replace(/[^\p{L}\p{N}]/gu, '')
          .slice(0, 40)
          .toLowerCase();
        return !seen.has(x.id) && !seen.has(k) && seen.add(x.id) && seen.add(k);
      })
      .slice(0, 20);
  });
  return {
    async list(geo) {
      if (!COUNTRIES.includes(geo)) throw new Error('없는 나라입니다.');
      const d = await load(geo);
      const full = (list) => list.map((x) => ({ ...x, news: add(x.news) }));
      return { ...d, list: full(d.list), old: full(d.old) };
    },
    async news(key) {
      if (!/^k\|(KR|US|JP|GB)\|[^|]{1,80}$/.test(key)) throw new Error('없는 검색어입니다.');
      return add(await more(key));
    },
  };
}
