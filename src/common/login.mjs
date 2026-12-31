// 인터넷 서버에서만 쓰는 로그인. 접속 암호(APP_KEY)는 Vercel 환경 변수에만 있습니다.
import { createHash, timingSafeEqual, createHmac } from 'node:crypto';
import { DAY } from './time.mjs';

// 암호에서 빈칸과 줄표를 빼고 대문자로 맞춥니다.
const normalizeKey = (s) =>
  String(s || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

// 접속 암호
const APP_KEY = normalizeKey(process.env.APP_KEY);

// 로그인을 며칠 동안 기억할지
const LOGIN_DAYS = 180;

// 두 값이 같은지 안전하게 비교합니다. (걸린 시간으로 암호를 짐작하지 못하게)
export const isSame = (a, b) =>
  timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

// 로그인 시각에 위조할 수 없는 서명을 붙입니다.
const signTime = (t) =>
  createHmac('sha256', APP_KEY)
    .update('news-picker:' + t)
    .digest('base64url');

// 쓸 만한 암호가 정해져 있는지
const hasKey = APP_KEY.length >= 16;

// 암호가 맞는지 봅니다.
export const isRightKey = (k) => hasKey && isSame(normalizeKey(k), APP_KEY);

// 로그인한 기기에 남길 쿠키를 만듭니다.
export const loginCookie = () => {
  const t = Date.now() + LOGIN_DAYS * DAY;
  return `np=${t}.${signTime(t)}; Path=/; Max-Age=${LOGIN_DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
};

// 로그인한 기기인지 봅니다.
export function isSignedIn(req) {
  const m = /(?:^|;\s*)np=(\d+)\.([\w-]+)/.exec(req.headers.cookie || '');
  return !!m && hasKey && Number(m[1]) > Date.now() && isSame(m[2], signTime(m[1]));
}

// 인터넷 서버의 화면에만 더하는 설정(앱처럼 설치하기 등)
export const CLOUD_HEAD =
  '<link rel="manifest" href="/app.webmanifest" crossorigin="use-credentials"><link rel="apple-touch-icon" href="/icon-180.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="뉴스 골라보기"><meta name="robots" content="noindex"><script>window.CLOUD=1</script>';

// 로그인 화면
export const LOGIN_PAGE = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>뉴스 골라보기</title><meta name="viewport" content="width=device-width,initial-scale=1">${CLOUD_HEAD}
<style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-items:center;background:light-dark(#f2f4f6,#0f1216);color:light-dark(#191f28,#eef1f4);font:17px/1.6 "Malgun Gothic",system-ui,sans-serif;word-break:keep-all}form{background:light-dark(#fff,#1a1e24);border-radius:28px;padding:36px 28px;width:min(400px,calc(100vw - 32px));box-sizing:border-box}h1{font-size:26px;margin:0 0 6px;letter-spacing:-.03em}p{margin:0 0 20px;color:light-dark(#4e5968,#c0c8d2)}input,button{font:inherit;width:100%;box-sizing:border-box;min-height:54px;border:0;border-radius:16px;padding:10px 18px}input{background:light-dark(#f2f4f6,#2a3039);color:inherit}button{background:#1b6fe8;color:#fff;font-weight:700;margin-top:10px}#e{color:light-dark(#d22030,#ff9393);margin:14px 0 0;font-size:15px}</style></head>
<body><form id="f"><h1>뉴스 골라보기</h1><p>접속 암호를 넣어 주세요. 이 기기에서는 한 번만 넣으면 돼요.</p><input id="k" type="password" autocomplete="current-password" aria-label="접속 암호" required><button>들어가기</button><p id="e" role="alert"></p></form>
<script>const k=document.getElementById('k'),e=document.getElementById('e');async function go(){e.textContent='';try{const r=await fetch('/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({key:k.value})});if(r.ok)location.replace('/');else e.textContent=(await r.json()).error}catch{e.textContent='연결하지 못했어요. 다시 눌러 주세요.'}}
document.getElementById('f').onsubmit=v=>{v.preventDefault();go()};if(location.hash.startsWith('#k=')){k.value=decodeURIComponent(location.hash.slice(3));history.replaceState(null,'','/');go()}</script></body></html>`;
