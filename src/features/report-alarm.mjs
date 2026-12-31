// 보고서 알림: 앱을 열지 않아도 정해진 시각에 오늘의 보고서를 휴대폰이나 PC로 보냅니다.
import { HOUR, MINUTE } from '../common/time.mjs';

// 하루(1000분의 1초 단위)
const DAY = 864e5;

// 한국 시간은 세계 표준시보다 9시간 빠릅니다.
const KOREA_TIME = 9 * HOUR;

// 이만큼 늦으면 그날 알림은 보내지 않습니다.
const MAX_LATE = 3 * HOUR;

// 정한 시각보다 이만큼 먼저 보고서를 준비합니다.
const PREPARE_EARLY = 20 * MINUTE;

// 이 안에 쓴 보고서면 새로 쓰지 않습니다.
const FRESH_TIME = 60 * MINUTE;

// 알림을 보내도 되는 곳(구글, 애플, 마이크로소프트, 모질라)
const PUSH_HOSTS =
  /^(fcm\.googleapis\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*notify\.windows\.com|([\w-]+\.)*push\.services\.mozilla\.com)$/;

// 시각을 한국 날짜 "2026-12-31"로 바꿉니다.
const dateKey = (t) => new Date(t + KOREA_TIME).toISOString().slice(0, 10);

// "08:00", "08:30"처럼 30분 단위의 시각인지 봅니다.
const isValidTime = (s) => /^([01]\d|2[0-3]):[03]0$/.test(s || '');

// 잠시 기다립니다.
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

// 아직 챙겨야 하는 가장 가까운 알림 시각. 자정 무렵에는 어제나 내일 것일 수 있습니다.
function nextSlot(time, now) {
  for (const d of [-1, 0, 1]) {
    const day = dateKey(now + d * DAY);
    const at = Date.parse(`${day}T${time}:00+09:00`);
    if (now < at + MAX_LATE) return { id: `${day} ${time}`, at, day };
  }
}

// 브라우저가 준 알림 주소가 올바른지 검사합니다.
function checkSubscription(s) {
  let u;
  try {
    u = new URL(s.endpoint);
  } catch {
    throw new Error('이 기기의 알림 주소를 읽지 못했어요.');
  }
  if (u.protocol !== 'https:' || u.port || !PUSH_HOSTS.test(u.hostname) || s.endpoint.length > 1000)
    throw new Error('이 브라우저의 알림은 지원하지 않아요.');
  if (!/^[\w-]{80,100}=*$/.test(s.keys?.p256dh || '') || !/^[\w-]{16,40}=*$/.test(s.keys?.auth || ''))
    throw new Error('이 기기의 알림 정보가 올바르지 않아요.');
  return { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } };
}

// tools: { load, change, reports, refresh, send(sub, text), clock?, patience? }
export function makePush(tools) {
  const clock = tools.clock || Date.now;
  const patience = tools.patience ?? 200000;
  const fill = (d) => ({ time: '08:00', last: '', subs: [], ...d });
  const past = (time) => {
    const s = nextSlot(time, clock());
    return s.at <= clock() ? s.id : '';
  }; // 이미 지난 시각을 고르면 오늘은 보내지 않습니다.
  const view = (d, endpoint) => ({
    time: d.time,
    on: d.subs.some((s) => s.endpoint === endpoint),
    devices: d.subs.length,
  });

  const latest = async (day) => {
    await tools.reports.read(true);
    return (
      (day && (await tools.reports.get('rd' + day))) ||
      tools.reports
        .index()
        .list.filter((r) => r.kind === 'day')
        .sort((a, b) => b.from - a.from)[0]
    );
  };
  const note = (r, today) =>
    JSON.stringify({
      title: r.id === 'rd' + today ? '오늘의 뉴스 보고서' : `${r.name} 뉴스 보고서`,
      body: r.top.map((t, i) => `${i + 1}. ${String(t).slice(0, 80)}`).join('\n'),
      id: r.id,
    });
  async function deliver(subs, text) {
    let sent = 0;
    const gone = [];
    await Promise.all(
      subs.map(async (s) => {
        try {
          await tools.send(s, text);
          sent++;
        } catch (e) {
          if (e.statusCode === 404 || e.statusCode === 410) gone.push(s.endpoint);
          else console.error('알림 보내기 실패:', e.statusCode || e.message);
        }
      }),
    );
    if (gone.length)
      await tools.change('push', (d) => {
        d = fill(d);
        d.subs = d.subs.filter((s) => !gone.includes(s.endpoint));
        return d;
      });
    return { sent, gone: gone.length };
  }
  // 보고서가 오래됐으면 새로 씁니다. 오래 걸리면 기다리지 않고 있는 것으로 보냅니다.
  async function prepare(day) {
    const id = 'rd' + day;
    const old = await latest(day);
    const t = clock();
    if (dateKey(t) !== day || (old?.id === id && t - old.at < FRESH_TIME)) return;
    let done = false;
    const job = (async () => {
      await tools.refresh();
      await tools.reports.start(id);
    })()
      .catch((e) => console.error('알림용 보고서 실패:', e.message))
      .finally(() => {
        done = true;
      });
    for (const end = Date.now() + patience; !done && Date.now() < end;) {
      await Promise.race([job, wait(1000)]);
      if ((await tools.reports.get(id))?.at > (old?.id === id ? old.at : 0)) break;
    }
  }

  async function tick() {
    const d = fill(await tools.load('push', true));
    if (!d.subs.length) return '받는 기기 없음';
    const s = nextSlot(d.time, clock());
    if (d.last === s.id || clock() < s.at - PREPARE_EARLY) return '아직 아님';
    await prepare(s.day);
    if (clock() < s.at) return '보고서 준비함';
    const r = await latest(s.day);
    if (!r) return '보고서 없음';
    // 같은 알림이 두 번 가지 않게 먼저 표시하고, 하나도 못 보냈으면 표시를 지워 다음 번에 다시 보냅니다.
    let mine = false;
    let subs = [];
    await tools.change('push', (v) => {
      v = fill(v);
      mine = v.last !== s.id && v.time === d.time;
      subs = v.subs;
      if (!mine) return undefined;
      v.last = s.id;
      return v;
    });
    if (!mine) return '이미 보냄';
    const { sent, gone } = await deliver(subs, note(r, s.day));
    if (!sent && gone < subs.length)
      await tools.change('push', (v) => {
        v = fill(v);
        if (v.last !== s.id) return undefined;
        v.last = '';
        return v;
      });
    return `보냄 ${sent}/${subs.length}`;
  }

  async function api(request) {
    let out;
    const endpoint = String(request.endpoint || request.sub?.endpoint || '');
    const edit = (fn) =>
      tools.change('push', (d) => {
        d = fill(d);
        fn(d);
        out = d;
        return d;
      });
    if (request.op === 'get') out = fill(await tools.load('push', true));
    else if (request.op === 'on') {
      const sub = checkSubscription(request.sub || {});
      if (request.time && !isValidTime(request.time)) throw new Error('시각을 다시 골라 주세요.');
      await edit((d) => {
        d.subs = [
          ...d.subs.filter((s) => s.endpoint !== sub.endpoint && s.endpoint !== request.old),
          sub,
        ].slice(-10);
        if (request.time && (request.time !== d.time || d.subs.length === 1)) {
          d.time = request.time;
          d.last = past(request.time);
        }
      });
    } else if (request.op === 'time') {
      if (!isValidTime(request.time)) throw new Error('시각을 다시 골라 주세요.');
      await edit((d) => {
        if (d.time !== request.time) {
          d.time = request.time;
          d.last = past(request.time);
        }
      });
    } else if (request.op === 'off')
      await edit((d) => {
        d.subs = d.subs.filter((s) => s.endpoint !== endpoint);
      });
    else if (request.op === 'test') {
      out = fill(await tools.load('push', true));
      const sub = out.subs.find((s) => s.endpoint === endpoint);
      if (!sub) throw new Error('먼저 알림을 켜 주세요.');
      const today = dateKey(clock());
      const r = await latest(today);
      if (!r) throw new Error('아직 보고서가 없어요. 보고서가 생긴 뒤 다시 눌러 주세요.');
      if (!(await deliver([sub], note(r, today))).sent)
        throw new Error('알림을 보내지 못했어요. 알림을 껐다가 다시 켜 주세요.');
    } else throw new Error('요청 형식 오류');
    return view(out, endpoint);
  }
  return { tick, api };
}
