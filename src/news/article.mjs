// 기사 원문에서 본문만 뽑고, 비슷한 기사를 찾습니다.
import { parseHTML } from 'linkedom';
import { Readability } from '@mozilla/readability';
import { toList, toPlainText, download, splitWords } from '../common/tools.mjs';
import { safeDownload } from '../features/fact-check.mjs';
import { feedBodies, newsById } from '../common/memory.mjs';
import { newsState } from './collect.mjs';

// 읽어 둔 본문
const articleBodies = new Map();

// 빈칸과 빈 줄을 정리합니다.
const tidyText = (t) =>
  t
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
    .slice(0, 9000);

// HTML에서 기사 본문만 뽑습니다. 언론사마다 방법이 달라 차례로 시도합니다.
export function extractBody(html) {
  // 조선일보: 페이지에 들어 있는 기사 데이터
  const fusion = html.match(/Fusion\.globalContent=(\{[\s\S]*?\});Fusion\./)?.[1];
  if (fusion)
    try {
      const t = tidyText(
        toList(JSON.parse(fusion).content_elements)
          .filter((e) => e.type === 'text')
          .map((e) => toPlainText(e.content))
          .join('\n'),
      );
      if (t.length > 200) return t;
    } catch {
      /* 아래 방법으로 */
    }
  // JTBC: 화면 코드에 실려 오는 기사 본문
  if (html.includes('self.__next_f')) {
    let flight = '';
    for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g))
      try {
        flight += JSON.parse(m[1]);
      } catch {
        /* 건너뜀 */
      }
    const m = flight.match(
      /"(?:articleInnerTextContent|articleBody|articleContent|contents?)":("(?:[^"\\]|\\.){200,}")/,
    );
    if (m)
      try {
        return tidyText(toPlainText(JSON.parse(m[1])));
      } catch {
        /* 아래 방법으로 */
      }
  }
  const { document } = parseHTML(html);
  const box = document.querySelector('[itemprop=articleBody]');
  if (box) {
    for (const e of box.querySelectorAll('script,style,button')) e.remove();
    const t = tidyText(box.textContent);
    if (t.length > 30) return t;
  }
  return tidyText(new Readability(document).parse()?.textContent || '');
}

// 기사 본문을 가져옵니다.
export async function getArticleBody(item) {
  if (articleBodies.has(item.id)) return articleBodies.get(item.id);
  let text = '';
  try {
    text = extractBody(
      item.source === 'place'
        ? (await safeDownload(item.url, 12000)).text
        : await (await download(item.url)).text(),
    );
  } catch {
    /* 본문을 못 읽으면 RSS 요약만 씁니다 */
  }
  const out = text.length > 30 ? text : feedBodies.get(item.id) || '';
  if (out) {
    articleBodies.set(item.id, out);
    if (articleBodies.size > 300) articleBodies.delete(articleBodies.keys().next().value);
  }
  return out;
}

// 제목의 낱말이 2개 이상 겹치는 기사를 찾습니다.
export function findRelated(item, n = 4) {
  const a = splitWords(item.title);
  return newsState.ids
    .map((i) => newsById.get(i))
    .filter((x) => x && x.type === 'article' && x.id !== item.id)
    .map((x) => [x, [...splitWords(x.title)].filter((w) => a.has(w)).length])
    .filter((x) => x[1] >= 2)
    .sort((x, y) => y[1] - x[1])
    .slice(0, n)
    .map((x) => x[0]);
}
