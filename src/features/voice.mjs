// 공유용 영상과 읽어 주기에 쓸 목소리를 이 PC의 윈도우 한국어 음성으로 만듭니다. 인터넷 서버나 음성이 없는
// PC에서는 쓰지 않습니다.
import { spawn } from 'node:child_process';

// 읽을 글은 명령에 넣지 않고 stdin으로만 넘깁니다.
const VOICE_SCRIPT = `$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Speech
$in=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd().Trim()))|ConvertFrom-Json
$s=New-Object System.Speech.Synthesis.SpeechSynthesizer
$v=$s.GetInstalledVoices()|Where-Object{$_.Enabled -and $_.VoiceInfo.Culture.Name -eq 'ko-KR'}|Select-Object -First 1
if(-not $v){exit 3};$s.SelectVoice($v.VoiceInfo.Name)
foreach($x in $in){$m=New-Object IO.MemoryStream;$s.SetOutputToWaveStream($m);$s.SpeakSsml($x);$s.SetOutputToNull();[Console]::Out.WriteLine([Convert]::ToBase64String($m.ToArray()))}`;

// 글자를 XML에 안전하게 넣을 수 있게 바꿉니다.
const escapeXml = (t) => t.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

// 만들어 둔 목소리
const madeVoices = new Map();

let voiceJob = Promise.resolve(); // 목소리는 한 번에 하나씩 차례로 만듭니다.

// 문장마다 목소리를 만듭니다. 캐릭터마다 높낮이가 다릅니다.
function makeVoices(scenes, calm) {
  return new Promise((ok, no) => {
    const ssml = scenes.map(
      (c) =>
        `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="ko-KR"><prosody pitch="${c.who === 'a' ? (calm ? '+10%' : '+35%') : calm ? '-5%' : '-15%'}" rate="${calm ? '+8%' : '+20%'}">${escapeXml(c.say)}</prosody></speak>`,
    );
    const p = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-EncodedCommand',
        Buffer.from(VOICE_SCRIPT, 'utf16le').toString('base64'),
      ],
      { windowsHide: true },
    );
    const timer = setTimeout(() => p.kill(), 40000);
    let out = '';
    p.stdout.setEncoding('latin1').on('data', (c) => {
      out += c;
    });
    p.stderr.resume();
    p.on('error', (e) => {
      clearTimeout(timer);
      no(e);
    });
    p.on('close', (code) => {
      clearTimeout(timer);
      const list = out.split(/\r?\n/).filter(Boolean);
      code === 0 && list.length === scenes.length ? ok(list) : no(new Error('음성 만들기 실패 ' + code));
    });
    p.stdin.on('error', () => {});
    p.stdin.end(Buffer.from(JSON.stringify(ssml)).toString('base64'));
  });
}

// 목소리를 돌려줍니다. 한 번 만든 것은 다시 씁니다.
export async function getVoices(s) {
  if (process.platform !== 'win32' || process.env.VERCEL) return [];
  if (!madeVoices.has(s.id)) {
    const job = voiceJob.then(() => makeVoices(s.scenes, s.tone === 'calm'));
    voiceJob = job.catch(() => {});
    madeVoices.set(s.id, job);
    job.catch(() => madeVoices.delete(s.id));
    if (madeVoices.size > 20) madeVoices.delete(madeVoices.keys().next().value);
  }
  return madeVoices.get(s.id);
}
