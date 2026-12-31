// 언론사 RSS와 유튜브 채널에서 뉴스를 모읍니다.
import { xml, toList, toText, toPlainText, httpsOnly, shortHash, download } from '../common/tools.mjs';
import { newsById, feedBodies } from '../common/memory.mjs';
import { CLOUD, load, save } from '../common/storage.mjs';
import { STUDY, CHANNELS } from './news-sources.mjs';
import { MINUTE, HOUR } from '../common/time.mjs';
import { FEEDS, waitUntil, NEWS_HOURS } from '../common/settings.mjs';
import { myRoom } from '../features/my-room.mjs';

// 지금 목록에 있는 뉴스 id, 가져온 시각, 실패한 매체
export let newsState = { at: 0, ids: [], failed: [], study: [], studyAt: 0 };

let refreshJob = null; // 뉴스를 가져오는 중이면 그 작업

// 언론사 RSS 하나를 읽습니다.
async function readFeed(f) {
  const d = xml.parse(await (await download(f.url)).text());
  return toList(d.rss?.channel?.item ?? d['rdf:RDF']?.item)
    .filter((x) => !/chosun\.com\/(jp|english|cn)\//.test(toText(x.link)))
    .map((x, i) => {
      const url = httpsOnly(toText(x.link).trim());
      const raw = toText(x.description);
      const media =
        toList(x['media:content'])[0]?.['@url'] ||
        toList(x['media:thumbnail'])[0]?.['@url'] ||
        toList(x.enclosure)[0]?.['@url'] ||
        raw.match(/<img[^>]+src=['"]?(https:[^'"\s>]+)/)?.[1];
      const t = Date.parse(toText(x.pubDate) || toText(x['dc:date']));
      const id = shortHash(url);
      // 날짜를 주지 않는 언론사는 처음 본 시각과 피드 순서로 자리를 정하고, 화면에는 시각을 쓰지 않습니다.
      const when = t ? { time: t } : { time: newsById.get(id)?.time ?? Date.now() - i * 3e5, noTime: true };
      // 피드에 본문을 함께 주는 언론사는 그것을 씁니다.
      const full = toPlainText(x['content:encoded']).slice(0, 9000);
      if (full.length > 200) feedBodies.set(id, full);
      return {
        id,
        type: 'article',
        source: f.id,
        name: f.name,
        region: f.region || 'kr',
        title: toPlainText(x.title),
        desc: (toPlainText(raw) || full).slice(0, 400),
        url,
        image: httpsOnly(media).replace(/(ichef\.bbci\.co\.uk\/ace\/standard\/)240\//, '$1800/'),
        ...when,
      };
    });
}

// 유튜브 채널 하나를 읽습니다.
async function readChannel(c) {
  const d = xml.parse(
    await (
      await download(
        'https://www.youtube.com/feeds/videos.xml?' +
          (c.playlist ? 'playlist_id=' + c.playlist : 'channel_id=' + c.channel),
      )
    ).text(),
  );
  return toList(d.feed?.entry).map((x) =>
    makeVideo(toText(x['yt:videoId']), {
      source: c.id,
      name: c.name,
      region: c.region || 'kr',
      title: toPlainText(x.title),
      desc: toText(x['media:group']?.['media:description']).slice(0, 9000),
      time: Date.parse(toText(x.published)),
      ...(c.kind && { group: 'eco', kind: c.kind }),
    }),
  );
}

// 유튜브 영상을 뉴스와 같은 모양의 자료로 만듭니다.
const makeVideo = (v, o) => ({
  id: 'v' + v,
  type: 'video',
  video: v,
  url: 'https://www.youtube.com/watch?v=' + v,
  image: `https://i.ytimg.com/vi/${v}/mqdefault.jpg`,
  ...o,
});

let savedAt = 0; // 보관함에 마지막으로 저장한 시각

// 서버는 쉬었다 켜지면 기억이 비므로, 피드에서 밀려난 최근 뉴스를 따로 보관해 둡니다.
if (CLOUD)
  try {
    for (const [k, x] of Object.entries((await load('news')) || {})) if (!newsById.has(k)) newsById.set(k, x);
  } catch (e) {
    console.error('뉴스 보관함 읽기 실패:', e.message);
  }

// 경제 공부 영상을 가져옵니다. 30분에 한 번만 합니다.
async function refreshStudy() {
  if (Date.now() - newsState.studyAt < 30 * MINUTE) return [];
  const res = await Promise.allSettled(STUDY.map(readChannel));
  const ids = [];
  const failed = [];
  res.forEach((r, i) => {
    if (r.status === 'rejected') {
      failed.push(STUDY[i].name);
      ids.push(...newsState.study.filter((k) => newsById.get(k)?.source === STUDY[i].id));
      return;
    }
    for (const item of r.value)
      if (item.title && !/Packs BRAND/.test(item.title) && !ids.includes(item.id)) {
        newsById.set(item.id, item);
        ids.push(item.id);
      }
  });
  newsState.study = ids;
  if (!failed.length) newsState.studyAt = Date.now();
  return failed;
}

// 모든 언론사와 채널에서 뉴스를 새로 가져옵니다.
export function refreshNews() {
  return (refreshJob ??= (async () => {
    const all = [...FEEDS.map((f) => [f, readFeed]), ...CHANNELS.map((c) => [c, readChannel])];
    const [res, lost] = await Promise.all([Promise.allSettled(all.map(([s, fn]) => fn(s))), refreshStudy()]);
    const now = Date.now();
    const ids = new Set();
    const failed = lost;
    res.forEach((r, i) => {
      if (r.status === 'rejected') return failed.push(all[i][0].name);
      for (const item of r.value)
        if (item.url && item.title && item.time > now - NEWS_HOURS * HOUR && item.time < now + HOUR) {
          newsById.set(item.id, item);
          ids.add(item.id);
        }
    });
    if (ids.size)
      newsState = {
        ...newsState,
        at: now,
        ids: [...ids].sort((a, b) => newsById.get(b).time - newsById.get(a).time),
        failed,
      };
    else newsState.failed = failed;
    if (newsById.size > 6000)
      for (const k of newsById.keys())
        if (!ids.has(k) && !newsById.get(k).pinned && !newsState.study.includes(k) && !myRoom.saved[k]) {
          newsById.delete(k);
          feedBodies.delete(k);
        }
    if (CLOUD && ids.size && now - savedAt > 120 * MINUTE) {
      savedAt = now;
      waitUntil(
        save(
          'news',
          Object.fromEntries(
            [...newsById]
              .filter(([, x]) => x.time > now - NEWS_HOURS * HOUR || x.source === 'link')
              .slice(-4000)
              .map(([k, x]) => [k, { ...x, desc: x.desc.slice(0, 600) }]),
          ),
        ).catch((e) => console.error('뉴스 보관 실패:', e.message)),
      );
    }
  })().finally(() => {
    refreshJob = null;
  }));
}

// 사용자가 넣은 유튜브 주소를 뉴스 목록에 더합니다.
export async function addLink(request) {
  let u;
  try {
    u = new URL(String(request.url).trim());
  } catch {
    throw new Error('주소를 다시 확인해 주세요.');
  }
  const h = u.hostname.replace(/^(www|m)\./, '');
  const v =
    h === 'youtu.be'
      ? u.pathname.slice(1)
      : h === 'youtube.com'
        ? u.searchParams.get('v') || u.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1]
        : '';
  if (!/^[\w-]{11}$/.test(v || '')) throw new Error('유튜브 영상 주소만 넣을 수 있습니다.');
  const old = newsById.get('v' + v);
  if (old) return old;
  let o;
  try {
    o = await (
      await download(
        'https://www.youtube.com/oembed?format=json&url=' +
          encodeURIComponent('https://www.youtube.com/watch?v=' + v),
      )
    ).json();
  } catch {
    throw new Error('영상 정보를 가져오지 못했습니다. 비공개이거나 삭제된 영상일 수 있습니다.');
  }
  const item = makeVideo(v, {
    source: 'link',
    name: String(o.author_name || '유튜브'),
    region: /[가-힣]/.test(o.title) ? 'kr' : 'world',
    title: String(o.title || '제목 없음'),
    desc: '',
    time: Date.now(),
    pinned: true,
  });
  newsById.set(item.id, item);
  return item;
}
