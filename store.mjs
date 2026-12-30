// 저장 위치: 이 PC에서는 파일, 인터넷 서버(Vercel)에서는 비공개 Blob 저장소를 씁니다.
import { readFile, writeFile, rename } from 'node:fs/promises';
export const CLOUD = !!process.env.VERCEL;
const blob = CLOUD ? await import('@vercel/blob') : null;
const at = (n) => new URL(`./${n}.json`, import.meta.url), etags = new Map();

// 없으면 null, 읽기에 실패하면 오류를 냅니다. 실패를 "비어 있음"으로 여기면 저장한 것을 지울 수 있습니다.
export async function load(name, fresh = false) {
  if (!CLOUD) { try { return JSON.parse(await readFile(at(name), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } }
  const r = await blob.get(name + '.json', { access: 'private', useCache: !fresh });
  if (!r) { etags.delete(name); return null; }
  const d = JSON.parse(await new Response(r.stream).text()); etags.set(name, r.blob.etag.replace(/^W\//, '')); return d; // 압축되어 오면 앞에 W/ 가 붙는데, 저장할 때는 떼야 합니다.
}
export async function save(name, data) {
  if (!CLOUD) { const tmp = new URL(`./${name}.tmp`, import.meta.url); await writeFile(tmp, JSON.stringify(data, null, name === 'my-room' ? 1 : 0)); return rename(tmp, at(name)); }
  const r = await blob.put(name + '.json', JSON.stringify(data), { access: 'private', allowOverwrite: true, contentType: 'application/json', cacheControlMaxAge: 60 });
  etags.set(name, r.etag);
}
// 최신 내용을 읽고 고쳐서 저장합니다. 그 사이 다른 기기가 바꿨으면 다시 읽고 고칩니다.
let turn = Promise.resolve();
export async function change(name, fix) {
  if (!CLOUD) { const job = turn.then(async () => { const d = fix(await load(name)); if (d !== undefined) await save(name, d); }); turn = job.catch(() => {}); return job; }
  for (let n = 0; ; n++) {
    const d = fix(await load(name, true)); if (d === undefined) return;
    const tag = etags.get(name);
    try { await blob.put(name + '.json', JSON.stringify(d), { access: 'private', contentType: 'application/json', cacheControlMaxAge: 60, ...(tag ? { ifMatch: tag } : { allowOverwrite: false }) }); return; }
    catch (e) { if (n >= 3 || !(e instanceof blob.BlobPreconditionFailedError || /already exists/i.test(e.message))) throw e; await new Promise((ok) => setTimeout(ok, 100 + Math.random() * 300)); }
  }
}
