// 서버의 시작점. 뉴스를 주기적으로 가져오고, 화면의 요청을 알맞은 기능에 넘깁니다.
import { readFile } from 'node:fs/promises';
import QR from 'qrcode';
import http from 'node:http';
import { refreshNews, newsState, addLink } from './src/news/collect.mjs';
import { CLOUD } from './src/common/storage.mjs';
import { PUBLIC_FOLDER, PHONE_LINK_FILE } from './src/common/paths.mjs';
import { REFRESH_EVERY, FEEDS, waitUntil, PORT } from './src/common/settings.mjs';
import {
  autoReport,
  trends,
  reports,
  findPlaceNews,
  factCheck,
  handleFactCheck,
  ALARM_KEYS,
  push,
  getShorts,
  talk,
} from './src/connect.mjs';
import { MINUTE } from './src/common/time.mjs';
import { toList, shortHash } from './src/common/tools.mjs';
import { newsById } from './src/common/memory.mjs';
import { CHANNELS, STUDY, MARKETS } from './src/news/news-sources.mjs';
import { isRightKey, loginCookie, isSame, isSignedIn, LOGIN_PAGE, CLOUD_HEAD } from './src/common/login.mjs';
import { weather, worldText } from './src/features/world-map.mjs';
import { getVoices } from './src/features/voice.mjs';
import { isAllowedPc, serveAsk } from './src/common/pc-gemini.mjs';
import { findRelated } from './src/news/article.mjs';
import { askGemini, explainAiError } from './src/common/ai.mjs';
import { summarize, teach } from './src/features/summary.mjs';
import { pullMyRoom, updateMyRoom, myRoomView } from './src/features/my-room.mjs';
import { chat } from './src/features/side-chat.mjs';
import { translate } from './src/features/translate.mjs';
import { translateTitles, toView } from './src/news/titles.mjs';
import { getHot } from './src/news/hot-issue.mjs';
import { findMarketNews, explainMarket, getImpact } from './src/features/market.mjs';
import { sendJson, readBody, LOCAL_HOSTS, sendPage } from './src/common/http.mjs';

// 뉴스를 새로 가져옵니다. 실패해도 서버는 멈추지 않습니다.
const autoRefresh = () => refreshNews().catch((e) => console.error('자동 업데이트 실패:', e.message));

// 이 PC에서는 켜져 있는 동안 스스로 뉴스를 가져오고 보고서를 씁니다. (인터넷 서버는 vercel.json의 예약 실행을 씁니다)
if (!CLOUD) {
  autoRefresh().then(() => setTimeout(autoReport, 60000));
  setInterval(autoRefresh, REFRESH_EVERY);
  setInterval(autoReport, 30 * MINUTE);
}

// 인기 검색어는 5분마다 살펴 순위 변화를 기억합니다.
if (!CLOUD) {
  const look = () => trends.list('KR').catch((e) => console.error('인기 검색어 실패:', e.message));
  look();
  setInterval(look, 5 * MINUTE);
}

// 매체를 화면에 보낼 모양으로 바꿉니다.
const sourceView = (type) => (s) => ({
  group: s.kind && 'eco',
  kind: s.kind,
  id: s.id,
  name: s.name,
  type,
  region: s.region || 'kr',
});

// 휴대폰 연결 QR. 접속 암호가 들어 있어 로그인한 화면(서버)이나 이 PC에서만 줍니다.
async function phoneLink(req) {
  const link = CLOUD
    ? `https://${req.headers.host}/#k=${process.env.APP_KEY.trim()}`
    : (await readFile(PHONE_LINK_FILE, 'utf8').catch(() => '')).match(
        /href="(https:\/\/[\w.-]+\/#k=\w+)"/,
      )?.[1];
  if (!link) throw new Error('휴대폰 연결 정보가 없습니다.');
  const [url, key] = link.split('/#k=');
  return {
    svg: await QR.toString(link, { type: 'svg', margin: 2 }),
    host: url.replace('https://', ''),
    key: key.match(/.{1,5}/g).join('-'),
    link,
  };
}

// 서버가 새로 켜져 목록이 비었으면 먼저 채우고, 링크로 넣은 영상은 다시 찾아옵니다.
async function restoreNews(request) {
  if (!newsState.at) await refreshNews();
  // 지도에서 고른 지역 뉴스는 서버가 잊었으면 다시 찾아옵니다.
  if (
    toList(request.places).length &&
    [...toList(request.ids), request.id].some((i) => /^[0-9a-f]{12}$/.test(i || '') && !newsById.has(i))
  )
    await Promise.allSettled(
      toList(request.places)
        .slice(0, 3)
        .flatMap((p) => [findPlaceNews(String(p), 'ko'), findPlaceNews(String(p), 'en')]),
    );
  if ([...toList(request.ids), request.id].some((i) => /^[0-9a-f]{12}$/.test(i || '') && !newsById.has(i)))
    for (const x of await reports.refs().catch(() => [])) if (!newsById.has(x.id)) newsById.set(x.id, x);
  for (const i of [...toList(request.ids), request.id, ...toList(request.list).map((s) => s?.id)].slice(
    0,
    100,
  ))
    if (/^v[\w-]{11}$/.test(i || '') && !newsById.has(i))
      await addLink({ url: 'https://youtu.be/' + i.slice(1) }).catch(() => {});
}

// 화면 파일을 한 장으로 합칩니다. index.html에 적힌 css와 js 파일을 그 자리에 넣어 한 번에 보냅니다.
// 파일은 나누어 관리하고, 휴대폰에서는 한 번만 받아 빨리 열리게 하려는 것입니다.
async function buildPage() {
  const read = (name) => readFile(new URL(name, PUBLIC_FOLDER), 'utf8');
  const readAll = async (names) => (await Promise.all(names.map(read))).join('\n');
  const html = await read('index.html');
  const styles = [...html.matchAll(/<link rel="stylesheet" href="(css\/[\w-]+\.css)">/g)];
  const scripts = [...html.matchAll(/<script src="(js\/[\w-]+\.js)"><\/script>/g)];
  const css = await readAll(styles.map((m) => m[1]));
  const js = await readAll(scripts.map((m) => m[1]));
  // 스크립트를 { }로 감싸면 우리가 만든 이름이 브라우저의 이름과 섞이지 않습니다.
  return html
    .replace(styles[0][0], () => '<style>\n' + css + '</style>')
    .replace(scripts[0][0], () => '<script>\n{\n' + js + '}\n</script>')
    .replace(/\s*<link rel="stylesheet" href="css\/[^>]*>/g, '')
    .replace(/\s*<script src="js\/[^>]*><\/script>/g, '');
}

// 인터넷 서버의 문지기: 로그인한 기기만 들여보냅니다. 여기에서 이미 답을 보냈으면 true를 돌려줍니다.
async function handleCloudAccess(req, res) {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (req.method === 'POST' && req.headers.origin !== 'https://' + req.headers.host) {
    sendJson(res, 403, { error: '허용되지 않은 요청입니다.' });
    return true;
  }
  if (pathname === '/api/login' && req.method === 'POST') {
    const request = await readBody(req);
    if (!isRightKey(request.key)) {
      await new Promise((ok) => setTimeout(ok, 800));
      sendJson(res, 401, { error: '암호가 맞지 않아요.' });
      return true;
    }
    res.setHeader('set-cookie', loginCookie());
    sendJson(res, 200, { ok: true });
    return true;
  }
  if (pathname === '/api/ask' && req.method === 'POST') {
    if (isAllowedPc(req)) await serveAsk(res, await readBody(req), askGemini);
    else sendJson(res, 401, { error: '허용되지 않은 요청입니다.' });
    return true;
  }
  // 예약 실행: Vercel이 정해진 시각에 비밀값과 함께 부릅니다.
  if (/^\/api\/cron-[a-z]+$/.test(pathname)) {
    const k = process.env.CRON_SECRET || '';
    if (k.length < 16 || !isSame(req.headers.authorization || '', 'Bearer ' + k)) {
      sendJson(res, 401, { error: '권한이 없습니다.' });
      return true;
    }
    await refreshNews();
    await reports.start();
    console.log(
      '예약 실행 끝',
      pathname,
      reports.index().error || '정상',
      '보고서',
      reports.index().list.length,
    );
    sendJson(res, 200, { ok: true, error: reports.index().error });
    return true;
  }
  if (!isSignedIn(req)) {
    if (pathname.startsWith('/api/'))
      sendJson(res, 401, { error: '다시 로그인해 주세요. 화면을 새로고침하면 돼요.' });
    else sendPage(res, 200, LOGIN_PAGE);
    return true;
  }
  return false;
}

// 화면이 무언가를 부탁할 때(POST): 요약, 번역, 저장, 대화 등
async function handlePost(req, res, pathname) {
  if (!CLOUD && !LOCAL_HOSTS.some((h) => req.headers.origin === 'http://' + h))
    return sendJson(res, 403, { error: '허용되지 않은 요청입니다.' });
  const request = await readBody(req);
  if (pathname === '/api/push') {
    if (!CLOUD || !ALARM_KEYS.privateKey)
      return sendJson(res, 400, { error: '알림은 인터넷 주소로 연 화면에서 켤 수 있어요.' });
    try {
      return sendJson(res, 200, { ...(await push.api(request)), key: ALARM_KEYS.publicKey });
    } catch (e) {
      return sendJson(res, 400, { error: e.message });
    }
  }
  await restoreNews(request);
  if (pathname === '/api/reports') {
    await reports.read();
    const j =
      request.now || reports.index().working || (await reports.due())
        ? reports.start(request.now ? String(request.now) : '')
        : null;
    if (j) waitUntil(j);
    if (request.wait && j) await j;
    await reports.read();
    return sendJson(res, 200, reports.index());
  }
  if (pathname === '/api/check') return await handleFactCheck(res, request);
  if (pathname === '/api/summary') return await summarize(res, request);
  if (pathname === '/api/translate') return await translate(res, request);
  if (pathname === '/api/hot') return sendJson(res, 200, await getHot(request));
  if (pathname === '/api/why') return await explainMarket(res, request);
  if (pathname === '/api/impact') return sendJson(res, 200, await getImpact(request));
  if (pathname === '/api/voice') {
    const L = toList(request.scenes)
      .slice(0, 12)
      .map((c) => ({ who: c?.who === 'a' ? 'a' : 'b', say: String(c?.say || '').slice(0, 220) }))
      .filter((c) => c.say);
    try {
      return sendJson(res, 200, {
        wavs: L.length
          ? await getVoices({
              id: shortHash(JSON.stringify([L, !!request.calm])),
              scenes: L,
              tone: request.calm ? 'calm' : 'fun',
            })
          : [],
      });
    } catch (e) {
      console.error(e.message);
      return sendJson(res, 200, { wavs: [] });
    }
  }
  if (pathname === '/api/shorts') return sendJson(res, 200, await getShorts(request));
  if (pathname === '/api/chat') return await chat(res, request);
  if (pathname === '/api/ai') return await talk(res, request);
  if (pathname === '/api/teach') return await teach(res, request);
  if (pathname === '/api/my') {
    try {
      await updateMyRoom(request);
      return sendJson(res, 200, { ok: true });
    } catch (e) {
      return sendJson(res, 400, { error: e.message });
    }
  }
  if (pathname === '/api/titles') {
    try {
      return sendJson(res, 200, await translateTitles(request.ids));
    } catch (e) {
      console.error('제목 번역 실패:', e.message);
      return sendJson(res, 502, { error: explainAiError(e) });
    }
  }
  if (pathname === '/api/link') {
    try {
      return sendJson(res, 200, toView(await addLink(request)));
    } catch (e) {
      return sendJson(res, 400, { error: e.message });
    }
  }
  return sendJson(res, 404, { error: '없는 주소' });
}

// 화면이 자료를 가져갈 때(GET): 첫 화면, 뉴스 목록, 날씨 등
async function handleGet(req, res, pathname, searchParams) {
  if (pathname === '/api/news') {
    const age = Date.now() - newsState.at;
    if (age > REFRESH_EVERY + MINUTE || (searchParams.has('now') && age > 20000)) await refreshNews();
    return sendJson(res, 200, {
      at: newsState.at,
      failed: newsState.failed,
      markets: MARKETS.map(({ keys, ...m }) => m),
      sources: [
        ...FEEDS.map(sourceView('article')),
        ...CHANNELS.map(sourceView('video')),
        ...STUDY.map(sourceView('video')),
      ],
      items: [...newsState.ids, ...newsState.study].map((i) => toView(newsById.get(i))),
    });
  }
  if (pathname === '/api/my') {
    await pullMyRoom();
    return sendJson(res, 200, myRoomView());
  }
  if (pathname === '/api/checks')
    return sendJson(res, 200, {
      list: await factCheck.list(),
      exam: JSON.parse(await readFile(new URL('exam.json', PUBLIC_FOLDER), 'utf8').catch(() => '{}')),
    });
  if (pathname === '/api/phone') {
    try {
      return sendJson(res, 200, await phoneLink(req));
    } catch {
      return sendJson(res, 404, { error: '휴대폰 연결 정보를 찾지 못했어요.' });
    }
  }
  if (pathname === '/api/report') {
    const r = await reports.get(searchParams.get('id') || '');
    return r ? sendJson(res, 200, r) : sendJson(res, 404, { error: '보고서를 찾지 못했어요.' });
  }
  if (pathname === '/world.json') {
    res.writeHead(200, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'private, max-age=3600',
    });
    return res.end(worldText);
  }
  if (pathname === '/api/weather') {
    try {
      return sendJson(res, 200, await weather(searchParams.get('id') || ''));
    } catch (e) {
      console.error('날씨 실패:', e.message);
      return sendJson(res, 502, { error: '날씨를 가져오지 못했어요.' });
    }
  }
  if (pathname === '/api/trends') {
    try {
      const d = await trends.list(searchParams.get('geo') || 'KR');
      return sendJson(res, 200, {
        ...d,
        ...Object.fromEntries(
          ['list', 'old'].map((k) => [k, d[k].map((x) => ({ ...x, news: x.news.map(toView) }))]),
        ),
      });
    } catch (e) {
      console.error('인기 검색어 실패:', e.message);
      return sendJson(res, 502, { error: '인기 검색어를 가져오지 못했어요.' });
    }
  }
  if (pathname === '/api/place') {
    try {
      return sendJson(
        res,
        200,
        (await findPlaceNews(searchParams.get('id') || '', searchParams.get('lang'))).map(toView),
      );
    } catch (e) {
      console.error('지역 뉴스 실패:', e.message);
      return sendJson(res, 502, { error: '이 지역 뉴스를 가져오지 못했어요.' });
    }
  }
  if (CLOUD && !newsState.at) await refreshNews();
  if (pathname === '/api/market') {
    const m = MARKETS.find((x) => x.id === searchParams.get('id'));
    return sendJson(res, 200, m ? findMarketNews(m, 20).map(toView) : []);
  }
  if (pathname === '/api/related') {
    const item = newsById.get(searchParams.get('id'));
    return sendJson(res, 200, item ? findRelated(item).map(toView) : []);
  }
  if (pathname === '/') {
    const html = await buildPage();
    return sendPage(res, 200, CLOUD ? html.replace('</title>', () => '</title>' + CLOUD_HEAD) : html);
  }
  sendJson(res, 404, { error: '없는 주소' });
}

// 모든 요청이 처음 도착하는 곳.
export async function handler(req, res) {
  try {
    // 이 PC에서는 이 PC에서 연 화면만, 인터넷 서버에서는 로그인한 기기만 쓸 수 있게 막습니다.
    if (CLOUD) {
      if (await handleCloudAccess(req, res)) return;
    } else if (!LOCAL_HOSTS.includes(req.headers.host)) {
      return sendJson(res, 403, { error: '허용되지 않은 주소입니다.' });
    }
    const { pathname, searchParams } = new URL(req.url, 'http://localhost');
    if (req.method === 'POST') return await handlePost(req, res, pathname);
    return await handleGet(req, res, pathname, searchParams);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) sendJson(res, 500, { error: '서버 오류가 났습니다.' });
    else res.end();
  }
}

// 이 PC에서 서버를 켭니다.
if (!CLOUD)
  http
    .createServer(handler)
    .on('error', (e) => {
      console.error(
        e.code === 'EADDRINUSE'
          ? '이미 켜져 있습니다. 브라우저에서 http://localhost:' + PORT + ' 를 여세요.'
          : e.message,
      );
      process.exit(1);
    })
    .listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}`));

// 보고서 알림(api/notify.mjs)이 가져다 씁니다.
export { push };
