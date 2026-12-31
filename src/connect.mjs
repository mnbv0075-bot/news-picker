// 기능 파일들에 필요한 도구를 넘겨 이어 주는 곳.
import { makeReports } from './features/reports.mjs';
import { newsById } from './common/memory.mjs';
import { getArticleBody, extractBody } from './news/article.mjs';
import { splitWords, outletName, xml, toPlainText, shortHash, toList } from './common/tools.mjs';
import { askAi, explainAiError } from './common/ai.mjs';
import { titles, toView } from './news/titles.mjs';
import { groupCarefully, getHot } from './news/hot-issue.mjs';
import { load, change, CLOUD, save } from './common/storage.mjs';
import { makeFactCheck } from './features/fact-check.mjs';
import { searchNews, gatherSources } from './features/side-chat.mjs';
import { waitUntil, USE_GEMINI } from './common/settings.mjs';
import { sendJson } from './common/http.mjs';
import { makePush } from './features/report-alarm.mjs';
import { refreshNews } from './news/collect.mjs';
import { makePlaces } from './features/world-map.mjs';
import { makeTrends } from './features/trends.mjs';
import { makeShorts } from './features/shorts.mjs';
import { makeTalk } from './features/my-ai.mjs';
import { myRoom, pullMyRoom } from './features/my-room.mjs';

// 이슈 보고서
export const reports = makeReports({
  ask: askAi,
  body: getArticleBody,
  items: newsById,
  why: explainAiError,
  words: splitWords,
  group: async (pick) =>
    (await groupCarefully(pick, '하루'))
      .map((g) => ({ ...g, outlets: new Set(g.ids.map((i) => outletName(newsById.get(i)))).size }))
      .sort((a, b) => b.outlets - a.outlets),
  // 이슈 이름과 가장 잘 맞는 기사부터, 매체가 겹치지 않게 고릅니다.
  spread: (g) => {
    const w = [...splitWords(g.title)];
    const score = (x) =>
      (x.type === 'article' ? 1.5 : 0) +
      w.filter((v) => (x.title + (titles.get(x.id)?.t || '')).includes(v)).length;
    const seen = new Set();
    return g.ids
      .map((i) => newsById.get(i))
      .sort((a, b) => score(b) - score(a))
      .filter((x) => !seen.has(outletName(x)) && seen.add(outletName(x)));
  },
  snap: (x) => ({
    id: x.id,
    type: x.type,
    video: x.video,
    source: x.source,
    name: x.name,
    region: x.region,
    title: x.title,
    ko: titles.get(x.id)?.t,
    desc: (x.desc || '').slice(0, 200),
    url: x.url,
    image: x.image,
    time: x.time,
    noTime: x.noTime,
  }),
});

// 써야 할 보고서가 있으면 씁니다.
export const autoReport = () => reports.start();

// 사실 확인
export const factCheck = makeFactCheck({
  ask: askAi,
  extract: extractBody,
  xml,
  plain: toPlainText,
  search: (q, n) => searchNews(q, n),
  body: getArticleBody,
  words: splitWords,
  load,
  change,
  items: newsById,
  outlet: (x) => outletName(x),
  hash: shortHash,
});

// 화면에서 부탁한 사실 확인 일을 합니다.
export async function handleFactCheck(res, request) {
  try {
    if (request.op === 'vote') return sendJson(res, 200, { list: await factCheck.vote(request) });
    if (request.op === 'remove')
      return sendJson(res, 200, { list: await factCheck.remove(String(request.id)) });
    if (request.op === 'exam')
      return sendJson(res, 200, await factCheck.exam(toList(request.cases), !!request.plain));
    const job = factCheck.start(request);
    waitUntil(job.catch(() => {}));
    return sendJson(res, 200, await job);
  } catch (e) {
    console.error('사실 확인 실패:', e.message);
    return sendJson(res, 502, { error: /[요]\.$/.test(e.message) ? e.message : explainAiError(e) });
  }
}

// 알림을 보낼 때 쓰는 열쇠
export const ALARM_KEYS = {
  subject: 'https://' + (process.env.VERCEL_PROJECT_PRODUCTION_URL || 'localhost'),
  publicKey: (process.env.VAPID_PUBLIC_KEY || '').trim(),
  privateKey: (process.env.VAPID_PRIVATE_KEY || '').trim(),
};

// 알림을 보내는 도구(인터넷 서버에서만 씁니다)
const webpush = CLOUD ? await import('web-push') : null;

// 보고서 알림
export const push = makePush({
  load,
  change,
  reports,
  refresh: () => refreshNews(),
  send: (sub, text) =>
    webpush.sendNotification(sub, text, {
      vapidDetails: ALARM_KEYS,
      TTL: 12 * 3600,
      urgency: 'high',
      timeout: 10000,
    }),
});

// 세계 지도의 지역 뉴스
const places = makePlaces({ items: newsById, xml, plain: toPlainText, hash: shortHash });

// 인기 검색어
export const trends = makeTrends({
  items: newsById,
  xml,
  plain: toPlainText,
  hash: shortHash,
  bing: places.bing,
  start: CLOUD ? null : await load('trends').catch(() => null),
  keep: CLOUD ? null : (d) => save('trends', d).catch((e) => console.error('검색어 저장 실패:', e.message)),
});

// 지도에서 고른 곳과 인기 검색어(k|로 시작)는 같은 방식으로 뉴스를 찾습니다.
export const findPlaceNews = (id, lang) => (id.startsWith('k|') ? trends.news(id) : places.news(id, lang));

// 오늘의 쇼츠
export const getShorts = await makeShorts({
  ask: askAi,
  body: getArticleBody,
  items: newsById,
  outlet: outletName,
  titles: () => titles,
  hash: shortHash,
  load,
  save,
  why: explainAiError,
  waitUntil,
  view: toView,
  cloud: USE_GEMINI,
  hot: async () => {
    let h = await getHot({});
    if (!h.issues.length) h = await getHot({ wait: true });
    return h.issues;
  },
});

// 나의 AI
export const talk = makeTalk({
  ask: askAi,
  load,
  change,
  why: explainAiError,
  json: sendJson,
  waitUntil,
  cloud: CLOUD,
  gem: USE_GEMINI,
  gather: async (q, before) => {
    await pullMyRoom();
    return { ...(await gatherSources(q, before)), about: myRoom.about };
  },
  refOf: (id) => {
    const x = newsById.get(id);
    return { id, name: x.name, title: titles.get(id)?.t || x.ko || x.title, url: x.url };
  },
});
