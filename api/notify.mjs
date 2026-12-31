// 15분마다 Vercel이 부릅니다. 인터넷에는 공개되지 않는 함수입니다.
import { handleSchedule } from '@vercel/schedules';
import { push } from '../server.mjs';
export const POST = handleSchedule(async () => {
  console.log('알림 확인:', await push.tick());
});
