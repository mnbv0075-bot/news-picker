// 여러 파일이 함께 쓰는 작은 도구: 글자 다듬기, 주소에서 받기, 낱말 나누기.
import { XMLParser } from 'fast-xml-parser';
import { parseHTML } from 'linkedom';
import { createHash } from 'node:crypto';
import { REQUEST_HEADERS } from './settings.mjs';

// RSS(XML)를 읽는 도구
export const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  processEntities: { enabled: true, maxTotalExpansions: 200000, maxExpandedLength: 20000000 },
  htmlEntities: true,
});

// 값이 하나뿐이거나 없어도 언제나 목록으로 바꿉니다.
export const toList = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);

// XML 값을 글자로 바꿉니다.
export const toText = (x) => (x == null ? '' : typeof x === 'object' ? String(x['#text'] ?? '') : String(x));

// HTML 표시를 떼고 글자만 남깁니다.
export const toPlainText = (html) => {
  const once = (s) => parseHTML(`<!doctype html><html><body>${s}</body></html>`).document.body.textContent;
  return once(once(toText(html)).replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
};

// https 주소만 통과시킵니다.
export const httpsOnly = (u) => (/^https:\/\//.test(u || '') ? u : '');

// 글자를 짧은 고유 번호(12자)로 바꿉니다.
export const shortHash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 12);

// 주소에서 내용을 받습니다. 12초가 넘으면 그만둡니다.
export const download = async (url, ms = 12000) => {
  const r = await fetch(url, { headers: REQUEST_HEADERS, signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r;
};

// 어느 뉴스에나 나와서 비교에 도움이 되지 않는 낱말
const STOP_WORDS = new Set([
  '뉴스',
  '속보',
  '단독',
  '오늘',
  '관련',
  '대한',
  '위해',
  '이번',
  '라이브',
  'live',
  '생중계',
  '기자',
  '영상',
  'news',
  '2026년',
  '실시간',
  '에디터픽',
  'with',
  'from',
  'that',
  'this',
  'after',
  'over',
  'into',
  'says',
  'said',
  'what',
  'will',
  'have',
  'amid',
  'about',
  'their',
  'more',
  'than',
  'world',
  'video',
  'watch',
  'latest',
  'could',
  'they',
  'were',
  'been',
  'your',
  'when',
  'where',
]);

// 글을 낱말로 나누고 조사(은, 는, 이, 가 등)를 뗍니다.
export const splitWords = (s) =>
  new Set(
    s
      .toLowerCase()
      .split(/[^0-9a-z가-힣]+/)
      .map((w) => w.replace(/(에서|으로|에게|까지|부터|이|가|은|는|을|를|의|에|로|도|와|과)$/, ''))
      .filter((w) => w.length > (/^[a-z]+$/.test(w) ? 3 : 1) && !STOP_WORDS.has(w)),
  );

// 같은 회사의 신문과 유튜브를 한 매체로 셉니다. (예: "SBS 뉴스" → "SBS")
export const outletName = (x) => x.name.replace(/ (뉴스|독일|싱가포르|일본)$/, '');
