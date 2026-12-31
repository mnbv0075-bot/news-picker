// 저장 위치: 이 PC에서는 data 폴더의 파일, 인터넷 서버(Vercel)에서는 비공개 Blob 저장소를 씁니다.
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { DATA_FOLDER } from './paths.mjs';

// 인터넷 서버에서 실행 중인지
export const CLOUD = !!process.env.VERCEL;

// 인터넷 저장소 도구
const blob = CLOUD ? await import('@vercel/blob') : null;

// 이름으로 파일 위치를 찾습니다.
const fileOf = (n) => new URL(n + '.json', DATA_FOLDER);

if (!CLOUD) await mkdir(DATA_FOLDER, { recursive: true });

// 읽었을 때의 버전 표시. 그 사이 다른 기기가 고쳤는지 알아냅니다.
const versions = new Map();

// 이름으로 저장한 자료를 읽습니다.
// 없으면 null, 읽기에 실패하면 오류를 냅니다. 실패를 "비어 있음"으로 여기면 저장한 것을 지울 수 있습니다.
export async function load(name, fresh = false) {
  if (!CLOUD) {
    try {
      return JSON.parse(await readFile(fileOf(name), 'utf8'));
    } catch (e) {
      if (e.code === 'ENOENT') return null;
      throw e;
    }
  }
  const r = await blob.get(name + '.json', { access: 'private', useCache: !fresh });
  if (!r) {
    versions.delete(name);
    return null;
  }
  const d = JSON.parse(await new Response(r.stream).text());
  versions.set(name, r.blob.etag.replace(/^W\//, ''));
  return d; // 압축되어 오면 앞에 W/ 가 붙는데, 저장할 때는 떼야 합니다.
}

let writeJob = Promise.resolve(); // 마지막으로 줄을 선 저장 작업

// PC의 저장은 한 번에 하나씩 차례로 합니다. 동시에 저장하면 같은 임시 파일을 두고 부딪혀 실패합니다.
function inTurn(work) {
  const job = writeJob.then(work);
  writeJob = job.catch(() => {});
  return job;
}

// PC의 파일에 씁니다. 임시 파일에 먼저 써서, 도중에 꺼져도 원래 파일이 깨지지 않습니다.
async function writeToFile(name, text) {
  const tmp = new URL(name + '.tmp', DATA_FOLDER);
  await writeFile(tmp, text);
  // 백신 같은 다른 프로그램이 파일을 잠깐 잡고 있으면 윈도우가 거절하므로, 조금 기다렸다 다시 합니다.
  for (let n = 1; ; n++) {
    try {
      return await rename(tmp, fileOf(name));
    } catch (e) {
      if (n >= 10 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e;
      await new Promise((ok) => setTimeout(ok, 20 * n));
    }
  }
}

// 저장할 글로 바꿉니다. 공부방은 사람이 열어 보기 쉽게 줄을 나눕니다.
const toFileText = (name, data) => JSON.stringify(data, null, name === 'my-room' ? 1 : 0);

// 통째로 저장합니다.
export async function save(name, data) {
  if (!CLOUD) {
    const text = toFileText(name, data);
    return inTurn(() => writeToFile(name, text));
  }
  const r = await blob.put(name + '.json', JSON.stringify(data), {
    access: 'private',
    allowOverwrite: true,
    contentType: 'application/json',
    cacheControlMaxAge: 60,
  });
  versions.set(name, r.etag);
}

// 최신 내용을 읽고 고쳐서 저장합니다. 그 사이 다른 기기가 바꿨으면 다시 읽고 고칩니다.
export async function change(name, fix) {
  if (!CLOUD)
    return inTurn(async () => {
      const d = fix(await load(name));
      if (d !== undefined) await writeToFile(name, toFileText(name, d));
    });
  for (let n = 0; ; n++) {
    const d = fix(await load(name, true));
    if (d === undefined) return;
    const tag = versions.get(name);
    try {
      await blob.put(name + '.json', JSON.stringify(d), {
        access: 'private',
        contentType: 'application/json',
        cacheControlMaxAge: 60,
        ...(tag ? { ifMatch: tag } : { allowOverwrite: false }),
      });
      return;
    } catch (e) {
      if (n >= 3 || !(e instanceof blob.BlobPreconditionFailedError || /already exists/i.test(e.message)))
        throw e;
      await new Promise((ok) => setTimeout(ok, 100 + Math.random() * 300));
    }
  }
}
