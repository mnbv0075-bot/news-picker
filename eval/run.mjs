// 사실 확인 시험. 서버를 켜 둔 채로: node eval/run.mjs [횟수]   (인터넷 서버는 NEWS_URL과 APP_KEY를 넣습니다)
import { writeFile, readFile } from 'node:fs/promises';
import { CASES } from './cases.mjs';
const U = process.env.NEWS_URL || 'http://localhost:4321',
  times = Number(process.argv[2]) || 1,
  H = { 'content-type': 'application/json', origin: U };
if (process.env.APP_KEY) {
  const r = await fetch(U + '/api/login', {
    method: 'POST',
    headers: H,
    body: JSON.stringify({ key: process.env.APP_KEY }),
  });
  if (!r.ok) throw new Error('로그인 실패');
  H.cookie = r.headers.get('set-cookie').split(';')[0];
}
// 비슷한 정답끼리 묶이지 않게 섞어서 세 문제씩 냅니다.
const G = Array.from({ length: Math.ceil(CASES.length / 3) }, (_, i, L = Math.ceil(CASES.length / 3)) =>
  [0, 1, 2].map((k) => CASES[i + k * L]).filter(Boolean),
);
async function ask(group, plain) {
  for (let n = 0; ; n++) {
    const r = await fetch(U + '/api/check', {
        method: 'POST',
        headers: H,
        body: JSON.stringify({ op: 'exam', plain, cases: group.map(({ claim, src }) => ({ claim, src })) }),
      }),
      d = await r.json();
    if (r.ok) return d;
    if (n >= 2) throw new Error(d.error);
    await new Promise((ok) => setTimeout(ok, 20000));
  }
}
async function exam(plain) {
  const jobs = Array.from({ length: times }, () => G).flat(),
    rows = [];
  let at = 0;
  await Promise.all(
    [0, 1, 2, 3].map(async () => {
      while (at < jobs.length) {
        const g = jobs[at++],
          r = await ask(g, plain);
        g.forEach((c, i) => rows.push({ c, got: r[i].verdict, ai: r[i].ai, why: r[i].why, note: r[i].note }));
      }
    }),
  );
  const good = rows.filter((r) => r.got === r.c.a || r.got === r.c.also),
    flip = rows.filter((r) => ['support', 'refute'].includes(r.got) && r.got !== r.c.a && r.got !== r.c.also);
  const F = rows.filter((r) => r.c.fresh);
  return {
    rows,
    fresh: { total: F.length, right: F.filter((r) => good.includes(r)).length },
    total: rows.length,
    right: good.length,
    bold: flip.length,
    wrong: rows.filter((r) => !good.includes(r)),
  };
}
const [plain, now] = await Promise.all([exam(true), exam(false)]);
for (const [n, r] of [
  ['규칙 없이 물었을 때', plain],
  ['지금 방식', now],
]) {
  console.log(
    `\n${n}: ${r.total}개 중 ${r.right}개 맞음 (틀린 비율 ${(100 - (r.right / r.total) * 100).toFixed(1)}%), 단정했다가 틀림 ${r.bold}개, 새 문제만 ${r.fresh.total}개 중 ${r.fresh.right}개`,
  );
  for (const w of r.wrong)
    console.log(
      `  [${w.c.trap}] 정답 ${w.c.a}, 답 ${w.got}${w.ai && w.ai !== w.got ? ` (AI는 ${w.ai})` : ''}: ${w.note || w.why}`,
    );
}
if (process.env.SAVE) {
  const f = new URL('../public/exam.json', import.meta.url),
    old = JSON.parse(await readFile(f, 'utf8').catch(() => '{}')),
    s = (r) => ({ total: r.total, right: r.right, bold: r.bold, fresh: r.fresh });
  await writeFile(
    f,
    JSON.stringify(
      { ...old, [process.env.SAVE]: { at: Date.now(), cases: CASES.length, plain: s(plain), now: s(now) } },
      null,
      1,
    ),
  );
}
