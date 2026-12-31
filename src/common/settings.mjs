// 서버 전체가 함께 쓰는 설정값.
import { ALL_FEEDS } from '../news/news-sources.mjs';
import { CLOUD } from './storage.mjs';
import { USE_SERVER_AI } from './pc-gemini.mjs';
import { MINUTE } from './time.mjs';

// 인터넷 서버에서 오는 접속을 거절하는 언론사는 서버판에서 뺍니다.
export const FEEDS = ALL_FEEDS.filter((f) => !(CLOUD && f.name === '한국경제'));

// 인터넷 서버에서 화면에 답한 뒤에도 남은 일을 끝까지 하게 합니다. PC에서는 필요 없어 아무 일도 하지 않습니다.
export const { waitUntil } = CLOUD ? await import('@vercel/functions') : { waitUntil: () => {} };

// 이 PC에서 여는 주소의 번호(http://localhost:4321)
export const PORT = Number(process.env.PORT) || 4321;

// 제미나이로 답하는지
export const USE_GEMINI = CLOUD || USE_SERVER_AI;

// 요약과 대화에 쓰는 AI 모델
export const MAIN_MODEL = process.env.NEWS_MODEL || (USE_GEMINI ? 'main' : 'sonnet');

// 제목 번역에 쓰는 가벼운 모델
export const TITLE_MODEL = process.env.NEWS_TITLE_MODEL || (USE_GEMINI ? 'light' : 'haiku');

// 최근 몇 시간의 뉴스를 보관할지
export const NEWS_HOURS = 72;

// 뉴스를 스스로 다시 가져오는 간격
export const REFRESH_EVERY = (Number(process.env.NEWS_EVERY_MIN) || 5) * MINUTE;

// 언론사에 뉴스를 받으러 갈 때 함께 보내는 정보
export const REQUEST_HEADERS = {
  'user-agent': 'Mozilla/5.0 (compatible; NewsPicker/1.0)',
  'accept-language': 'ko',
};
