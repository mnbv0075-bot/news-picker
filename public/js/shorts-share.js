// 쇼츠 공유: 화면을 다시 그려 목소리와 함께 영상 파일로 만듭니다. 언론사 사진은 저작권이 있어 넣지 않습니다.

// 공유 창
const shareDialog = document.createElement('dialog');

shareDialog.id = 'shd';

shareDialog.setAttribute('aria-label', '쇼츠 공유');

document.body.append(shareDialog);

let videoJob = null; // 영상을 만드는 작업

// 만들던 영상을 멈추고 공유 창을 비웁니다.
const closeShare = () => {
  if (videoJob) {
    videoJob.stop = true;
    videoJob = null;
  }
  const v = shareDialog.querySelector('video');
  if (v) {
    v.pause();
    URL.revokeObjectURL(v.src);
  }
  shareDialog.replaceChildren();
};

shareDialog.onclose = closeShare;

shareDialog.onclick = (e) => {
  if (e.target === shareDialog || e.target.closest('[data-x]')) shareDialog.close();
};

// 공유 창 제목.
const shareHeadHtml = (t) => '<div class="qh"><h2>' + t + '</h2><button data-x>닫기</button></div>';

// 쇼츠의 근거 뉴스를 보여 줍니다.
function showShortsSources(s) {
  closeShare();
  shareDialog.innerHTML =
    shareHeadHtml('근거 뉴스') + '<div class="rel">' + s.items.map((x) => newsRowHtml(x)).join('') + '</div>';
  shareDialog.querySelector('.rel').onclick = (e) => {
    const b = e.target.closest('.r');
    if (b) {
      shareDialog.close();
      goTo(b.dataset.o);
    }
  };
  removeBrokenImages(shareDialog);
  if (!shareDialog.open) shareDialog.showModal();
  translateTitles(s.items);
}

// 공유할 글.
const shareText = (s) => {
  const x = s.items.find((x) => x.type === 'article') || s.items[0];
  return (
    s.hook +
    '\n' +
    s.scenes.at(-1).say +
    (x ? '\n\n원문(' + x.name + '): ' + x.url : '') +
    '\n(AI가 뉴스로 만든 요약이라 틀릴 수 있어요)'
  );
};

// 공유 창을 엽니다.
function openShare(s) {
  closeShare();
  shareDialog.innerHTML =
    shareHeadHtml('공유하기') +
    '<button class="k" data-g="vid">영상으로 만들기</button>' +
    (navigator.share ? '<button class="o" data-g="txt">글과 원문 링크 보내기</button>' : '') +
    '<button class="o" data-g="copy">글과 원문 링크 복사</button><p id="shm" role="status">영상은 재생 시간만큼(약 ' +
    Math.max(10, Math.round(s.scenes.reduce((n, c) => n + c.say.length * 0.13 + 0.6, 3) / 10) * 10) +
    '초) 걸려요. 뉴스 사진은 언론사에 저작권이 있어서, 공유 영상에는 캐릭터와 그림만 넣어요.</p>';
  if (!shareDialog.open) shareDialog.showModal();
  shareDialog.querySelector('[data-g=vid]').onclick = () => makeVideo(s);
  shareDialog.querySelector('[data-g=copy]').onclick = async () => {
    try {
      await navigator.clipboard.writeText(shareText(s));
      $('shm').textContent = '복사했어요. 원하는 곳에 붙여 넣으세요.';
    } catch {
      $('shm').textContent = '복사하지 못했어요.';
    }
  };
  const t = shareDialog.querySelector('[data-g=txt]');
  if (t)
    t.onclick = () =>
      navigator.share({ title: s.hook, text: shareText(s) }).catch((e) => {
        if (e.name !== 'AbortError') $('shm').textContent = '공유 창을 열지 못했어요. 복사를 이용해 주세요.';
      });
}

// SVG 글자를 그림으로 바꿉니다.
const svgToImage = (t) =>
  new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = no;
    i.src = 'data:image/svg+xml,' + encodeURIComponent(t);
  });

// 쇼츠를 영상 파일로 만듭니다. 순서: 목소리 받기, 글꼴과 그림 준비, 한 장면씩 그리며 녹화, 파일로 저장.
async function makeVideo(s) {
  const J = (videoJob = { stop: false });
  const mime = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'].find(
    (m) => window.MediaRecorder?.isTypeSupported(m),
  );
  const fail = (t) => {
    if (videoJob === J) {
      videoJob = null;
      shareDialog.innerHTML = shareHeadHtml('공유하기') + '<p class="err">' + escapeHtml(t) + '</p>';
    }
  };
  if (!mime) return fail('이 브라우저에서는 영상을 만들 수 없어요. 크롬이나 엣지에서 해 주세요.');
  shareDialog.innerHTML =
    shareHeadHtml('영상 만드는 중') +
    '<canvas width="720" height="1280"></canvas><progress max="1" value="0"></progress><p id="shm" role="status">목소리를 준비하고 있어요.</p>';
  const cv = shareDialog.querySelector('canvas');
  const g = cv.getContext('2d');
  const pr = shareDialog.querySelector('progress');
  const calm = s.tone === 'calm';
  const F = '"Black Han Sans","Pretendard Variable",sans-serif';
  let rec = null;
  let iv = 0;
  let src = [];
  try {
    const c = getAudioContext();
    const dest = c.createMediaStreamDestination();
    let wav = [];
    try {
      const r = await postJson('/api/voice', {
        short: s.id,
        scenes: s.scenes.map(({ who, say }) => ({ who, say })),
        calm,
      });
      if (r.ok)
        wav = await Promise.all(
          (await r.json()).wavs.map((b) =>
            c.decodeAudioData(Uint8Array.from(atob(b), (x) => x.charCodeAt(0)).buffer),
          ),
        );
    } catch {}
    if (J.stop) return;
    const all =
      s.hook +
      s.scenes.map((x) => x.say).join('') +
      '뉴스 골라보기 출처 AI가 만든 요약이라 틀릴 수 있어요' +
      sourceNames(s);
    await Promise.race([
      Promise.all([
        document.fonts.load('60px "Black Han Sans"', all),
        document.fonts.load('700 28px "Pretendard Variable"', all),
      ]),
      new Promise((k) => setTimeout(k, 6000)),
    ]).catch(() => {});
    const face = {};
    for (const w of 'ab') {
      const t = CHARACTERS[w][1];
      face[w] = [
        await svgToImage(t),
        await svgToImage(t.replace('class="mo"', 'transform="translate(0 -14) scale(1 1.27)"')),
      ];
    }
    if (J.stop) return;
    let T = 0.15;
    const sc = s.scenes.map((x, i) => {
      const d = wav[i] ? wav[i].duration + 0.12 : Math.max(1.7, x.say.length * 0.13 + 0.5);
      const o = { ...x, at: T, d, B: splitCaption(x.say) };
      T += d;
      return o;
    });
    const end = T;
    const total = T + 2.2;
    const [a, b] = splitTitle(s.hook);
    const [c1, c2] = calm
      ? ['#33445a', '#141b26']
      : SHORTS_COLORS[Math.max(0, shortsData.list.indexOf(s)) % SHORTS_COLORS.length];
    const say = (t, y, px, col, line) => {
      g.font = px + 'px ' + F;
      const w = g.measureText(t).width;
      if (w > 670) g.font = (px * 670) / w + 'px ' + F;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      if (line) {
        g.lineWidth = line;
        g.strokeStyle = '#000';
        g.strokeText(t, 360, y);
      }
      g.fillStyle = col;
      g.fillText(t, 360, y);
    };
    const frame = (t) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, 720, 1280);
      if (a) say(a, 170, 68, '#fff');
      say(b, 242, 68, calm ? '#8fc7ff' : '#a6ff1f');
      const G = g.createLinearGradient(0, 290, 720, 1050);
      G.addColorStop(0, c1);
      G.addColorStop(1, c2);
      g.save();
      g.beginPath();
      g.rect(0, 290, 720, 760);
      g.clip();
      g.fillStyle = G;
      g.fillRect(0, 290, 720, 760);
      g.fillStyle = '#ffffff14';
      for (let i = 0; i < 7; i++) {
        g.beginPath();
        g.arc(((i * 137 + t * (22 + i * 5)) % 900) - 90, 360 + ((i * 211) % 640), 50 + i * 17, 0, 7);
        g.fill();
      }
      const x = sc.findLast((x) => t >= x.at) || sc[0];
      const u = t - x.at;
      if (t < end) {
        if (x.em) {
          const k = Math.min(1, u / 0.22);
          const z = 150 * (k < 1 ? k * 1.15 : 1 + Math.sin(u * 3) * 0.04);
          g.font = z + 'px "Segoe UI Emoji","Apple Color Emoji",sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = '#fff';
          g.fillText(x.em, 360, 430);
        }
        const f = face[x.who][u < x.d - 0.2 ? Math.floor(t * 8) % 2 : 0];
        const y = calm ? 0 : Math.abs(Math.sin(t * 7)) * 14;
        const q = Math.min(1, u / 0.18);
        const W = calm ? 210 : 270;
        g.drawImage(f, x.who === 'a' ? 40 : 680 - W, 1050 - W * 1.04 * q - y + 8, W, W * 1.04);
        let n = 0;
        while (x.B[n + 1] && u >= (x.d * 0.93 * x.B[n + 1][1]) / x.say.length) n++;
        const tx = x.B[n][0];
        say(
          tx.replace(/[.,]$/, ''),
          640,
          62,
          !calm && isKeyCaption(tx, x.big) ? '#ff4438' : x.who === 'a' ? '#ffe14a' : '#fff',
          15,
        );
      } else {
        say('뉴스 골라보기', 600, 76, '#fff', 14);
        say('출처 ' + sourceNames(s), 700, 40, '#fff', 9);
      }
      g.restore();
      g.textAlign = 'center';
      g.font = '700 26px "Pretendard Variable",sans-serif';
      g.fillStyle = '#c9ced6';
      g.fillText('출처 ' + sourceNames(s), 360, 1110);
      g.fillText('AI가 만든 요약이라 틀릴 수 있어요', 360, 1150);
      g.fillStyle = '#ffffff40';
      g.fillRect(14, 1262, 692, 5);
      g.fillStyle = '#ff0033';
      g.fillRect(14, 1262, 692 * Math.min(1, t / total), 5);
    };
    frame(0);
    const st = new MediaStream([...cv.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    rec = new MediaRecorder(st, { mimeType: mime, videoBitsPerSecond: 4e6 });
    const parts = [];
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    const stopped = new Promise((k) => {
      rec.onstop = k;
    });
    rec.start(1000);
    const t0 = c.currentTime + 0.1;
    sc.forEach((x, i) => {
      if (wav[i]) {
        const n = c.createBufferSource();
        n.buffer = wav[i];
        n.connect(dest);
        n.start(t0 + x.at);
        src.push(n);
      }
      if (!calm) playEffect('pop', dest, 0.1 + x.at);
    });
    $('shm').textContent =
      (wav.length ? '' : '이 기기에서는 목소리를 넣을 수 없어 효과음만 들어가요. ') +
      '다 될 때까지 이 화면을 켜 두세요.';
    await new Promise((k) => {
      iv = setInterval(() => {
        const t = c.currentTime - t0;
        if (J.stop || t >= total) return k();
        frame(Math.max(0, t));
        pr.value = t / total;
      }, 1000 / 30);
    });
    clearInterval(iv);
    rec.stop();
    await stopped;
    st.getTracks().forEach((t) => t.stop());
    if (J.stop) return;
    const type = mime.split(';')[0];
    const ext = type.endsWith('mp4') ? 'mp4' : 'webm';
    const file = new File(parts, '쇼츠_' + s.hook.replace(/[\\/:*?"<>|]/g, '').trim() + '.' + ext, { type });
    const url = URL.createObjectURL(file);
    videoJob = null;
    shareDialog.innerHTML =
      shareHeadHtml('영상이 완성됐어요') +
      '<video controls playsinline src="' +
      url +
      '"></video>' +
      (navigator.canShare?.({ files: [file] })
        ? '<button class="k" data-g="send">앱으로 보내기</button>'
        : '') +
      '<button class="o" data-g="down">영상 저장 (' +
      (file.size / 1048576).toFixed(1) +
      'MB)</button><p id="shm" role="status">인스타그램, 유튜브, 카카오톡에 올릴 수 있어요. 올리기 전에 내용이 맞는지 원문을 확인하세요.</p>';
    shareDialog.querySelector('[data-g=down]').onclick = () => {
      const l = document.createElement('a');
      l.href = url;
      l.download = file.name;
      l.click();
      $('shm').textContent = '다운로드 폴더에 저장했어요.';
    };
    const n = shareDialog.querySelector('[data-g=send]');
    if (n)
      n.onclick = () =>
        navigator.share({ files: [file], title: s.hook }).catch((e) => {
          if (e.name !== 'AbortError') $('shm').textContent = '보내지 못했어요. 저장한 뒤 올려 주세요.';
        });
  } catch (e) {
    console.error(e);
    fail('영상을 만들지 못했어요. 다시 해 주세요.');
  } finally {
    clearInterval(iv);
    for (const n of src)
      try {
        n.stop();
      } catch {}
    if (rec?.state === 'recording') rec.stop();
  }
}
