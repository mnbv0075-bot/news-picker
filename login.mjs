// 인터넷 서버에서만 쓰는 로그인. 접속 암호(APP_KEY)는 Vercel 환경 변수에만 있습니다.
import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
const norm = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const KEY = norm(process.env.APP_KEY), DAYS = 180;
export const same = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
const sign = (t) => createHmac('sha256', KEY).update('news-picker:' + t).digest('base64url');
export const ready = KEY.length >= 16;
export const check = (k) => ready && same(norm(k), KEY);
export const cookie = () => { const t = Date.now() + DAYS * 864e5; return `np=${t}.${sign(t)}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`; };
export function signedIn(req) {
  const m = /(?:^|;\s*)np=(\d+)\.([\w-]+)/.exec(req.headers.cookie || '');
  return !!m && ready && Number(m[1]) > Date.now() && same(m[2], sign(m[1]));
}
export const HEAD = '<link rel="manifest" href="/app.webmanifest" crossorigin="use-credentials"><link rel="apple-touch-icon" href="/icon-180.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="뉴스 골라보기"><meta name="robots" content="noindex"><script>window.CLOUD=1</script>';
export const PAGE = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>뉴스 골라보기</title><meta name="viewport" content="width=device-width,initial-scale=1">${HEAD}
<style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-items:center;background:light-dark(#f2f4f6,#0f1216);color:light-dark(#191f28,#eef1f4);font:17px/1.6 "Malgun Gothic",system-ui,sans-serif;word-break:keep-all}form{background:light-dark(#fff,#1a1e24);border-radius:28px;padding:36px 28px;width:min(400px,calc(100vw - 32px));box-sizing:border-box}h1{font-size:26px;margin:0 0 6px;letter-spacing:-.03em}p{margin:0 0 20px;color:light-dark(#4e5968,#c0c8d2)}input,button{font:inherit;width:100%;box-sizing:border-box;min-height:54px;border:0;border-radius:16px;padding:10px 18px}input{background:light-dark(#f2f4f6,#2a3039);color:inherit}button{background:#1b6fe8;color:#fff;font-weight:700;margin-top:10px}#e{color:light-dark(#d22030,#ff9393);margin:14px 0 0;font-size:15px}</style></head>
<body><form id="f"><h1>뉴스 골라보기</h1><p>접속 암호를 넣어 주세요. 이 기기에서는 한 번만 넣으면 돼요.</p><input id="k" type="password" autocomplete="current-password" aria-label="접속 암호" required><button>들어가기</button><p id="e" role="alert"></p></form>
<script>const k=document.getElementById('k'),e=document.getElementById('e');async function go(){e.textContent='';try{const r=await fetch('/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({key:k.value})});if(r.ok)location.replace('/');else e.textContent=(await r.json()).error}catch{e.textContent='연결하지 못했어요. 다시 눌러 주세요.'}}
document.getElementById('f').onsubmit=v=>{v.preventDefault();go()};if(location.hash.startsWith('#k=')){k.value=decodeURIComponent(location.hash.slice(3));history.replaceState(null,'','/');go()}</script></body></html>`;
