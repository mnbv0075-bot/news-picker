// 화면(브라우저)과 주고받는 도구.
import { PORT } from './settings.mjs';
import { CLOUD } from './storage.mjs';

// 답을 JSON으로 보냅니다.
export const sendJson = (res, code, o) => {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(o));
};

// 화면이 보낸 JSON을 읽습니다. 20만 자가 넘으면 거절합니다.
export const readBody = (req) =>
  new Promise((ok, no) => {
    let s = '';
    req
      .setEncoding('utf8')
      .on('data', (c) => {
        s += c;
        if (s.length > 200000) {
          no(new Error('너무 깁니다.'));
          req.destroy();
        }
      })
      .on('end', () => {
        try {
          ok(JSON.parse(s || '{}'));
        } catch {
          no(new Error('요청 형식 오류'));
        }
      })
      .on('error', no);
  });

// 이 PC에서 열 때 허용하는 주소
export const LOCAL_HOSTS = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];

// 화면이 불러올 수 있는 곳을 정한 보안 규칙
const PAGE_SECURITY =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline' https://cdn.jsdelivr.net; font-src https://cdn.jsdelivr.net; img-src 'self' https: data:; media-src 'self' blob:; frame-src https://www.youtube-nocookie.com https://www.tradingview-widget.com; frame-ancestors 'none'";

// 화면(HTML)을 보냅니다.
export const sendPage = (res, code, html) => {
  res.writeHead(code, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': CLOUD ? 'private, no-store' : 'no-cache',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'content-security-policy': PAGE_SECURITY,
    ...(CLOUD && { 'x-robots-tag': 'noindex' }),
  });
  res.end(html);
};
