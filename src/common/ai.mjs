// AI에게 묻는 곳. 인터넷 서버는 Gemini, PC는 인터넷 서버를 거친 Gemini나 PC의 Claude를 씁니다.
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { MAIN_MODEL, USE_GEMINI } from './settings.mjs';
import { CLOUD } from './storage.mjs';
import { USE_SERVER_AI, askThroughServer } from './pc-gemini.mjs';
import { sendJson } from './http.mjs';

// PC에 설치된 Claude의 위치
const claudePath = path.join(
  homedir(),
  '.local',
  'bin',
  process.platform === 'win32' ? 'claude.exe' : 'claude',
);

// 실행할 Claude 프로그램
const CLAUDE = existsSync(claudePath) ? claudePath : 'claude';

let runningCount = 0; // 지금 하고 있는 AI 작업 수

// 한 번 만든 답. 같은 것을 다시 물으면 바로 돌려줍니다.
const answerCache = new Map();

// 인터넷 서버에서는 구글 Gemini 무료 키로 물어봅니다. 한도는 모델마다 따로라서, 한 모델이 막히면 다음 모델로 넘어갑니다.
const GEMINI_MODELS = {
  main: [
    'gemini-3-flash-preview',
    'gemini-3.5-flash-lite',
    'gemini-3.6-flash',
    'gemini-3.1-flash-lite',
    'gemini-helium',
  ],
  light: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3-flash-preview'],
};

// 한도에 닿은 모델은 잠시 건너뜁니다.
const restingModels = new Map();

// Gemini에게 묻습니다. 막히거나 늦으면 다음 모델로 넘어갑니다.
export async function askGemini({ system, input, model = MAIN_MODEL, models, onText, onChild = () => {} }) {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key) throw new Error('gemini nokey');
  const controller = new AbortController();
  onChild({ kill: () => controller.abort() });
  const all = models || GEMINI_MODELS[model] || GEMINI_MODELS.main;
  const open = all.filter((m) => !(restingModels.get(m) > Date.now()));
  const use = open.length ? open : all;
  let fail;
  for (const [n, m] of use.entries()) {
    // 답이 15초 안에 시작되지 않으면 다음 모델로 넘어갑니다. 글이 나오기 시작한 뒤에는 바꾸지 않습니다.
    const slow = new AbortController();
    const timer = n < use.length - 1 ? setTimeout(() => slow.abort(), 15000) : 0;
    let text = '';
    let end = '';
    let status = 0;
    let cut = false;
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', {
        method: 'POST',
        signal: AbortSignal.any([controller.signal, slow.signal, AbortSignal.timeout(120000)]),
        headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
        body: JSON.stringify({
          model: m,
          stream: true,
          reasoning_effort: 'low',
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: input },
          ],
        }),
      });
      if (!r.ok) {
        status = r.status;
        throw new Error('gemini ' + status + ' ' + m + ' ' + (await r.text()).slice(0, 300));
      }
      let buf = '';
      for await (const c of r.body.pipeThrough(new TextDecoderStream())) {
        buf += c;
        const lines = buf.split(/\r?\n/);
        buf = lines.pop();
        for (const l of lines) {
          if (!l.startsWith('data: {')) continue;
          const d = JSON.parse(l.slice(6));
          if (d.error) {
            status = Number(d.error.code) || 500;
            throw new Error('gemini ' + status + ' ' + (d.error.message || '오류'));
          }
          const t = d.choices?.[0]?.delta?.content || '';
          end = d.choices?.[0]?.finish_reason || end;
          if (t) {
            clearTimeout(timer);
            text += t;
            onText?.(t);
          }
        }
      }
      if (!text || !end) {
        cut = true;
        throw new Error(`답이 끝까지 오지 않음 ${m} ${text.length}자 ${end}`);
      }
      console.log('AI 답변', m);
      return text;
    } catch (e) {
      const stalled = slow.signal.aborted && !text;
      fail = stalled ? new Error('gemini 503 ' + m + ' 15초 동안 답이 없음') : e;
      // 화면에 이미 보여 준 글이 없으면, 중간에 끊긴 답은 버리고 다음 모델로 다시 씁니다.
      if (
        (text && onText) ||
        controller.signal.aborted ||
        !(stalled || cut || [404, 429, 500, 503].includes(status))
      )
        throw fail;
      if (status !== 500 && !cut) restingModels.set(m, Date.now() + (status === 429 ? 60000 : 300000));
      console.error('다음 모델로 넘어감:', fail.message.slice(0, 160));
    } finally {
      clearTimeout(timer);
    }
  }
  throw fail;
}

// 도구, 설정, MCP를 모두 끈 상태로 실행합니다. '나의 AI'에서 켰을 때만 인터넷 검색을 씁니다. 뉴스 본문은 stdin으로만 넘깁니다.
export function askAi(o) {
  if (CLOUD) return askGemini(o);
  if (USE_SERVER_AI) return askThroughServer(o);
  const {
    system,
    input,
    model = MAIN_MODEL,
    onText = () => {},
    onChild = () => {},
    web = false,
    onSearch = () => {},
  } = o;
  return new Promise((ok, no) => {
    const child = spawn(
      CLAUDE,
      [
        '-p',
        '--safe-mode',
        '--tools',
        web ? 'WebSearch' : '',
        ...(web ? ['--allowedTools', 'WebSearch'] : []),
        '--strict-mcp-config',
        '--no-session-persistence',
        '--model',
        model,
        '--system-prompt',
        system,
        '--output-format',
        'stream-json',
        '--include-partial-messages',
        '--verbose',
      ],
      { cwd: tmpdir(), windowsHide: true },
    );
    onChild(child);
    const timer = setTimeout(() => child.kill(), 240000);
    let buf = '';
    let text = '';
    let err = '';
    let tool = '';
    let gap = false;
    child.stdout.setEncoding('utf8').on('data', (c) => {
      buf += c;
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const l of lines) {
        let m;
        try {
          m = JSON.parse(l);
        } catch {
          continue;
        }
        const e = m.type === 'stream_event' ? m.event : null;
        if (e?.type === 'content_block_start' && e.content_block?.type === 'tool_use') {
          tool = '';
          gap = true;
          onSearch('');
        }
        if (e?.delta?.type === 'input_json_delta') tool += e.delta.partial_json || '';
        if (e?.type === 'content_block_stop' && tool) {
          try {
            onSearch(String(JSON.parse(tool).query || ''));
          } catch {
            /* 검색어 표시만 생략 */
          }
          tool = '';
        }
        if (e?.delta?.type === 'text_delta' && e.delta.text) {
          const t = (gap && text ? '\n\n' : '') + e.delta.text;
          gap = false;
          text += t;
          onText(t);
        }
        if (m.type === 'result' && m.is_error) err = String(m.result || m.subtype || '');
      }
    });
    child.stderr.setEncoding('utf8').on('data', (c) => {
      if (err.length < 500) err += c;
    });
    child.on('error', (e) => {
      clearTimeout(timer);
      no(e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      code === 0 && text && !err ? ok(text) : no(new Error(err || '종료 코드 ' + code));
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

// AI 오류를 사용자가 읽을 말로 바꿉니다.
export const explainAiError = (e) =>
  USE_GEMINI
    ? /gemini (연결|서버)/.test(e.message)
      ? '인터넷 서버에 연결하지 못했어요. 인터넷을 확인하고 다시 해 주세요.'
      : /nokey/.test(e.message)
        ? 'AI가 아직 연결되지 않았어요. PC에서 "AI 연결하기"를 실행해 Gemini 키를 넣어 주세요.'
        : /gemini (400|401|403)/.test(e.message)
          ? 'Gemini 키를 확인해 주세요. PC에서 "AI 연결하기"를 다시 실행하면 돼요.'
          : /gemini 429/.test(e.message)
            ? 'Gemini 무료 사용 한도에 닿았어요. 1분쯤 뒤에 다시 해 보고, 그래도 안 되면 내일 다시 써 주세요.'
            : /gemini 503/.test(e.message)
              ? 'Gemini가 지금 붐벼요. 잠시 후 다시 눌러 주세요.'
              : '완료하지 못했습니다. 다시 눌러 주세요.'
    : /ENOENT/.test(e.message)
      ? '이 PC에서 Claude Code를 찾지 못했습니다.'
      : /log ?in|auth|credential/i.test(e.message)
        ? 'Claude 로그인이 필요합니다. 터미널에서 claude를 실행해 로그인해 주세요.'
        : /limit/i.test(e.message)
          ? 'Claude 사용 한도에 닿았습니다. 잠시 후 다시 해 주세요.'
          : '완료하지 못했습니다. 다시 눌러 주세요.';

// AI 답을 오는 대로 화면에 보냅니다. 요약, 번역, 공부, 대화가 모두 이 함수를 씁니다.
export async function streamAnswer(res, key, system, makeInput, after) {
  const start = () =>
    res.writeHead(200, {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    });
  if (answerCache.has(key)) {
    start();
    return res.end(answerCache.get(key));
  }
  if (runningCount >= 2)
    return sendJson(res, 429, { error: '다른 작업을 하고 있습니다. 끝난 뒤 다시 눌러 주세요.' });
  runningCount++;
  let child;
  let gone = false;
  res.on('close', () => {
    gone = true;
    if (!res.writableFinished) child?.kill();
  });
  try {
    const input = await makeInput();
    if (gone) return;
    const text = await askAi({
      system,
      input,
      onChild: (c) => {
        child = c;
      },
      onText: (t) => {
        if (!res.headersSent) start();
        res.write(t);
      },
    });
    if (after) await after(text);
    else answerCache.set(key, text);
    if (answerCache.size > 100) answerCache.delete(answerCache.keys().next().value);
    res.end();
  } catch (e) {
    if (gone) return;
    console.error('AI 작업 실패:', e.message);
    if (res.headersSent) res.end('\n\n[중단됨] ' + explainAiError(e));
    else sendJson(res, 502, { error: explainAiError(e) });
  } finally {
    runningCount--;
  }
}
