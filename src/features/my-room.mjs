// 나의 공부방: 저장한 뉴스, 최근 본 뉴스, 메모, 대화를 보관합니다.
import { rename } from 'node:fs/promises';
import { DATA_FOLDER } from '../common/paths.mjs';
import { newsById } from '../common/memory.mjs';
import { CLOUD, load, save, change } from '../common/storage.mjs';
import { toList } from '../common/tools.mjs';
import { titles, toView } from '../news/titles.mjs';

// 공부방 파일
const ROOM_FILE = new URL('my-room.json', DATA_FOLDER);

// 빠진 칸을 빈 값으로 채웁니다.
const fillRoom = (d) => ({
  saved: d?.saved || {},
  seen: d?.seen || [],
  chat: d?.chat || [],
  about: d?.about || '',
});

// 공부방의 뉴스는 오래돼도 지워지지 않게 표시합니다.
const pinRoomNews = () => {
  for (const r of [...myRoom.seen, ...Object.values(myRoom.saved)])
    newsById.set(r.item.id, { ...r.item, pinned: true });
};

export let myRoom = { saved: {}, seen: [], chat: [], about: '' }; // 공부방 내용

if (!CLOUD)
  try {
    myRoom = fillRoom(await load('my-room'));
  } catch {
    await rename(ROOM_FILE, new URL('my-room.' + Date.now() + '.bad.json', DATA_FOLDER));
    console.error('공부방 파일을 읽지 못해 .bad.json 으로 옮겨 두었습니다.');
  }

pinRoomNews();

// 서버에서는 휴대폰과 PC가 함께 쓰므로 그때그때 저장소에서 최신 내용을 읽습니다.
export const pullMyRoom = async () => {
  if (CLOUD) {
    myRoom = fillRoom(await load('my-room', true));
    pinRoomNews();
  }
};

let roomWriteJob = Promise.resolve(); // 저장은 한 번에 하나씩 차례로 합니다.

// 공부방을 고치고 저장합니다.
export const changeMyRoom = (fix) => {
  const job = roomWriteJob.then(async () => {
    if (!CLOUD) {
      if (fix() !== false) await save('my-room', myRoom);
    } else
      await change('my-room', (d) => {
        myRoom = fillRoom(d);
        pinRoomNews();
        return fix() === false ? undefined : myRoom;
      });
  });
  roomWriteJob = job.catch((e) => console.error('공부방 저장 실패:', e.message));
  return job;
};

// 화면에서 부탁한 일(저장, 삭제, 메모 등)을 합니다.
export const updateMyRoom = (request) =>
  changeMyRoom(() => {
    const id = String(request.id || '');
    const item = newsById.get(id);
    const rec = Object.hasOwn(myRoom.saved, id) ? myRoom.saved[id] : null;
    const texts = (o) =>
      Object.fromEntries(
        ['sum', 'tr', 'study']
          .filter((k) => typeof o?.[k] === 'string' && o[k])
          .map((k) => [k, o[k].slice(0, 30000)]),
      );
    const snap = () => {
      const { pinned, ...x } = { ...item, ko: titles.get(id)?.t, kod: titles.get(id)?.d };
      return x;
    };
    if (request.op === 'save') {
      if (!item) throw new Error('목록이 바뀌었습니다. 새로 가져온 뒤 다시 해 주세요.');
      myRoom.saved[id] = {
        at: rec?.at || Date.now(),
        note: rec?.note || '',
        texts: { ...rec?.texts, ...texts(request.texts) },
        item: snap(),
      };
    } else if (request.op === 'remove') delete myRoom.saved[id];
    else if (request.op === 'note' && rec) rec.note = String(request.note || '').slice(0, 10000);
    else if (request.op === 'text' && rec) rec.texts = { ...rec.texts, ...texts(request.texts) };
    else if (request.op === 'seen' && item)
      myRoom.seen = [{ at: Date.now(), item: snap() }, ...myRoom.seen.filter((r) => r.item.id !== id)].slice(
        0,
        100,
      );
    else if (request.op === 'clearSeen') myRoom.seen = [];
    else if (request.op === 'clearChat') myRoom.chat = [];
    else if (request.op === 'about') myRoom.about = String(request.about || '').slice(0, 1000);
    else if (request.op === 'seenAll') {
      for (const s of toList(request.list).slice(0, 100)) {
        const x = newsById.get(String(s?.id));
        if (x) {
          const { pinned, ...y } = x;
          myRoom.seen = [
            {
              at: Math.min(Number(s.at) || Date.now(), Date.now()),
              item: { ...y, ko: titles.get(x.id)?.t ?? y.ko, kod: titles.get(x.id)?.d ?? y.kod },
            },
            ...myRoom.seen.filter((r) => r.item.id !== x.id),
          ].slice(0, 100);
        }
      }
    } else return false;
  });

// 화면에 보낼 공부방 내용.
export const myRoomView = () => ({
  chat: myRoom.chat,
  about: myRoom.about,
  saved: Object.values(myRoom.saved)
    .sort((a, b) => b.at - a.at)
    .map((r) => ({ ...r, item: toView(r.item) })),
  seen: myRoom.seen.map((r) => ({ at: r.at, item: toView(r.item) })),
});
