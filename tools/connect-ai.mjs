// Gemini 키를 받아 확인한 뒤 Vercel의 비밀 환경 변수에 넣고 다시 올립니다. 키는 파일에 저장하지 않습니다.
import { spawnSync } from 'node:child_process';
const say = (s = '') => console.log(s);
const ask = () =>
  new Promise((ok) => {
    process.stdout.write('  키 붙여넣기 (Ctrl+V 또는 마우스 오른쪽 버튼) 후 Enter: ');
    if (!process.stdin.isTTY) {
      let s = '';
      process.stdin
        .on('data', (d) => {
          s += d;
        })
        .on('end', () => ok(s.trim()));
      return;
    }
    let s = '';
    process.stdin.setRawMode(true);
    process.stdin.setEncoding('utf8');
    process.stdin.resume();
    const on = (d) => {
      d = d.replace(/\x1b\[20[01]~/g, '');
      for (const c of d) {
        if (c === '\u0003') process.exit(1);
        if (c === '\r' || c === '\n') {
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdin.off('data', on);
          say();
          return ok(s.trim());
        }
        if (c === '\b' || c === '\x7f') {
          if (s) {
            s = s.slice(0, -1);
            process.stdout.write('\b \b');
          }
        } else if (c > ' ') {
          s += c;
          process.stdout.write('*');
        }
      }
    };
    process.stdin.on('data', on);
  });
const vercel = (args, input) =>
  spawnSync('npx --yes vercel@latest ' + args, {
    cwd: import.meta.dirname + '/..',
    input: input ?? '',
    encoding: 'utf8',
    shell: true,
    timeout: 170000,
  });
say('\n  뉴스 골라보기 - Gemini AI 연결하기\n');
say('  키는 화면에 * 로만 보이고, 이 PC에 저장하지 않습니다.\n');
const key = await ask();
let good = false;
if (!/^[\w.-]{20,}$/.test(key)) say('  키 모양이 아니에요. AI Studio에서 키를 다시 복사해 주세요.');
else {
  say('  키를 확인하고 있어요...');
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', {
    headers: { 'x-goog-api-key': key },
    signal: AbortSignal.timeout(20000),
  }).catch(() => null);
  if (!r) say('  구글에 연결하지 못했어요. 인터넷을 확인하고 다시 해 주세요.');
  else if (!r.ok) say('  구글이 이 키를 받아 주지 않았어요 (' + r.status + '). 키를 다시 복사해 주세요.');
  else if (process.argv.includes('--check')) {
    good = true;
    say('  키가 맞아요. (확인만 했어요)');
  } else {
    say('  키가 맞아요. 서버에 안전하게 넣고 있어요...');
    const a = vercel('env add GEMINI_API_KEY production --sensitive --force', key);
    if (a.status !== 0)
      say(
        '  서버에 넣지 못했어요: ' +
          (a.stderr || a.stdout || '').replaceAll(key, '***').trim().split('\n').at(-1),
      );
    else {
      say('  페이지를 다시 올리고 있어요. 1분쯤 걸려요...');
      const d = vercel('deploy --prod --yes');
      good = d.status === 0;
      say(
        good
          ? '\n  끝났어요! 휴대폰에서 페이지를 새로고침해 보세요.'
          : '  다시 올리지 못했어요. Claude에게 "AI 연결이 안 돼"라고 알려 주세요.',
      );
    }
  }
}
process.exitCode = good ? 0 : 1;
