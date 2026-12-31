// PC에서도 제미나이로 답하게 합니다. 키는 인터넷 서버에만 있으므로, PC는 접속 암호로 만든 비밀값을 보여 주고
// 서버에 대신 물어봐 달라고 합니다.
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PHONE_LINK_FILE } from './paths.mjs';
import { CLOUD } from './storage.mjs';
import { isSame } from './login.mjs';

// 암호에서 빈칸과 줄표를 빼고 대문자로 맞춥니다.
const cleanKey = (s) =>
  String(s || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

// 접속 암호로 비밀값을 만듭니다.
const makePass = (key) =>
  'Bearer ' + createHmac('sha256', cleanKey(key)).update('news-picker:pc-ask').digest('base64url');

// "휴대폰 연결.html"에서 읽은 서버 주소와 암호
const serverLink =
  CLOUD || process.env.NEWS_AI === 'claude'
    ? null
    : (() => {
        try {
          return readFileSync(PHONE_LINK_FILE, 'utf8').match(/href="(https:\/\/[\w.-]+)\/#k=(\w+)"/);
        } catch {
          return null;
        }
      })();

// 연결 정보가 없으면 PC에 로그인된 Claude를 씁니다.
export const USE_SERVER_AI = !!serverLink && cleanKey(serverLink[2]).length >= 16;

// 비밀값이 맞는 PC인지 봅니다.
export const isAllowedPc = (req) =>
  cleanKey(process.env.APP_KEY).length >= 16 &&
  isSame(req.headers.authorization || '', makePass(process.env.APP_KEY));

// PC: 서버에 묻고, 글이 오는 대로 넘깁니다.
export async function askThroughServer({ system, input, model, models, onText, onChild = () => {} }) {
  const controller = new AbortController();
  onChild({ kill: () => controller.abort() });
  let r;
  try {
    r = await fetch(serverLink[1] + '/api/ask', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(290000)]),
      headers: {
        origin: serverLink[1],
        authorization: makePass(serverLink[2]),
        'content-type': 'application/json',
      },
      body: JSON.stringify({ system, input, model, models, live: !!onText }),
    });
  } catch (e) {
    throw controller.signal.aborted ? e : new Error('gemini 연결 실패: ' + e.message);
  }
  if (!r.ok) throw new Error('gemini 서버 응답 ' + r.status);
  let text = '';
  let buf = '';
  let done = false;
  for await (const c of r.body.pipeThrough(new TextDecoderStream())) {
    buf += c;
    const list = buf.split('\n');
    buf = list.pop();
    for (const l of list) {
      if (!l.trim()) continue;
      const o = JSON.parse(l);
      if (o.error) throw new Error(o.error);
      if (o.t) {
        text += o.t;
        onText?.(o.t);
      }
      if (o.done) done = true;
    }
  }
  if (!done || !text) throw new Error('gemini 답이 끝까지 오지 않음');
  return text;
}

// 인터넷 서버: 비밀값이 맞는 PC의 질문을 제미나이에 전합니다.
export async function serveAsk(res, b, ask) {
  let child;
  res.on('close', () => {
    if (!res.writableFinished) child?.kill();
  });
  const out = (o) => {
    if (!res.destroyed) res.write(o ? JSON.stringify(o) + '\n' : '\n');
  };
  res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' });
  out();
  const beat = setInterval(out, 10000);
  try {
    const text = await ask({
      system: String(b.system || ''),
      input: String(b.input || ''),
      model: b.model === 'light' ? 'light' : 'main',
      ...(Array.isArray(b.models) &&
        b.models.length && {
          models: b.models
            .slice(0, 6)
            .map(String)
            .filter((m) => /^gemini-[\w.-]+$/.test(m)),
        }),
      onChild: (c) => {
        child = c;
      },
      ...(b.live && { onText: (t) => out({ t }) }),
    });
    if (!b.live) out({ t: text });
    out({ done: true });
  } catch (e) {
    console.error('PC 질문 실패:', e.message.slice(0, 200));
    out({ error: e.message.slice(0, 200) });
  }
  clearInterval(beat);
  res.end();
}
