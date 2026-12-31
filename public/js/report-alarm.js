// 보고서 알림: 이 기기에서 켜면 앱을 열지 않아도 정해진 시각에 옵니다.

// 알림을 켰는지와 받을 시각
let alarm = { on: localStorage.pushOn === '1', time: localStorage.pushTime || '08:00' };

// "08:00"을 "오전 8:00"으로 바꿉니다.
const formatAmPm = (t) => {
  const [a, b] = t.split(':').map(Number);
  return (a < 12 ? '오전 ' : '오후 ') + (a % 12 || 12) + ':' + String(b).padStart(2, '0');
};

// 보고서 목록 위의 알림 단추.
const alarmButtonHtml = () =>
  '<button class="pn" id="pnb0"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 10a6 6 0 0 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7zM10 20.5h4"/></svg><span>' +
  (window.CLOUD && alarm.on
    ? '매일 ' + formatAmPm(alarm.time) + '에 알림이 와요'
    : '정해진 시간에 알림 받기') +
  '<small>' +
  (window.CLOUD && alarm.on
    ? '눌러서 시간을 바꾸거나 끌 수 있어요.'
    : '앱을 열지 않아도 오늘의 보고서를 보내 드려요.') +
  '</small></span></button>';

// 알림 설정을 이 기기에 남깁니다.
const saveAlarm = (d) => {
  alarm = { on: d.on, time: d.time };
  setting('pushOn', d.on ? '1' : '0');
  setting('pushTime', d.time);
  if (currentTab === 'rp') drawReportList();
};

// 서버에 알림 설정을 보냅니다.
const postAlarm = async (b) => {
  const r = await postJson('/api/push', b);
  const d = await r.json();
  if (!r.ok) throw Error(d.error);
  return d;
};

// 알림을 받는 프로그램(sw.js)을 준비합니다.
const registerWorker = async () => {
  await navigator.serviceWorker.register('/sw.js');
  return navigator.serviceWorker.ready;
};

// 브라우저에서 알림 주소를 받습니다.
const subscribeAlarm = async (reg, key) => {
  const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  let s = await reg.pushManager.getSubscription();
  if (
    s &&
    s.options.applicationServerKey &&
    String(new Uint8Array(s.options.applicationServerKey)) !== String(raw)
  ) {
    await s.unsubscribe();
    s = null;
  }
  return s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
};

// 오류를 사용자가 읽을 말로 바꿉니다.
const alarmErrorText = (e) =>
  e.message === 'Failed to fetch'
    ? '서버에 연결하지 못했어요.'
    : e.name === 'AbortError' || e.name === 'NotAllowedError'
      ? '이 브라우저가 알림을 막고 있어요. 브라우저의 알림 설정을 확인해 주세요.'
      : e.message;

// 알림 설정 창을 엽니다.
async function openAlarm() {
  const b = $('pnb');
  const d = $('pnd');
  const say = (t) => {
    b.innerHTML = '<p>' + t + '</p>';
  };
  say('확인하고 있어요.');
  if (!d.open) d.showModal();
  try {
    if (!window.CLOUD) {
      const r = await fetch('/api/phone');
      const p = await r.json();
      if (!r.ok) throw Error(p.error);
      b.innerHTML =
        '<p>이 화면은 PC가 켜져 있을 때만 작동해서, 알림은 인터넷 주소에서 켜야 해요.</p><p>휴대폰은 QR로 연 화면에서, PC는 아래 버튼으로 연 화면에서 <b>이슈 보고서 &gt; 정해진 시간에 알림 받기</b>를 누르세요.</p><p><a class="lk" target="_blank" rel="noopener">인터넷 주소로 열기</a></p>';
      b.querySelector('a').href = p.link;
      return;
    }
    if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) {
      const ios =
        /iPhone|iPad/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      say(
        ios
          ? '아이폰과 아이패드는 홈 화면에 추가한 앱에서만 알림을 받을 수 있어요. 사파리에서 <b>공유 &gt; 홈 화면에 추가</b>를 누르고, 새로 생긴 아이콘으로 열어 다시 눌러 주세요. iOS 16.4 이상이 필요해요.'
          : '이 브라우저는 알림을 지원하지 않아요. 크롬, 엣지, 삼성 인터넷에서 열어 주세요. 카카오톡 같은 앱 안에서 열었다면 브라우저로 다시 열어 주세요.',
      );
      return;
    }
    if (Notification.permission === 'denied') {
      say(
        '이 사이트의 알림이 막혀 있어요. 브라우저 설정의 사이트 권한에서 <b>알림</b>을 허용한 뒤 다시 눌러 주세요.',
      );
      return;
    }
    const reg = await registerWorker();
    const s = await reg.pushManager.getSubscription();
    const v = await postAlarm({ op: 'get', endpoint: s?.endpoint });
    saveAlarm(v);
    const opts = Array.from(
      { length: 48 },
      (_, i) => String(i >> 1).padStart(2, '0') + (i % 2 ? ':30' : ':00'),
    )
      .map(
        (t) =>
          '<option value="' + t + '"' + (t === v.time ? ' selected' : '') + '>' + formatAmPm(t) + '</option>',
      )
      .join('');
    b.innerHTML =
      '<p>' +
      (v.on
        ? '이 기기에서 알림을 받고 있어요.'
        : '매일 정한 시각에 AI가 새로 쓴 오늘의 보고서를 이 기기로 보내 드려요.') +
      '</p><label>받을 시각<select id="pnt">' +
      opts +
      '</select></label><p class="meta">한국 시간이고, 최대 20분쯤 늦을 수 있어요. 시각은 모든 기기에 똑같이 적용돼요.</p>' +
      (v.on
        ? '<button class="k" id="pnx1">지금 한번 받아 보기</button><button id="pnx0">이 기기 알림 끄기</button>'
        : '<button class="k" id="pnx2">알림 켜기</button>') +
      '<p id="pnm" role="status"></p>';
    const run = (el, fn) => async () => {
      const m = $('pnm');
      el.disabled = true;
      m.className = '';
      m.textContent = '잠시만 기다려 주세요.';
      try {
        m.textContent = (await fn()) || '';
      } catch (e) {
        m.className = 'err';
        m.textContent = alarmErrorText(e);
      }
      el.disabled = false;
    };
    if (v.on) {
      $('pnt').onchange = run($('pnt'), async () => {
        const n = await postAlarm({ op: 'time', time: $('pnt').value, endpoint: s.endpoint });
        saveAlarm(n);
        return '매일 ' + formatAmPm(n.time) + '으로 바꿨어요.';
      });
      $('pnx1').onclick = run($('pnx1'), async () => {
        await postAlarm({ op: 'test', endpoint: s.endpoint });
        return '보냈어요. 몇 초 안에 알림이 떠요. 안 보이면 기기의 알림 설정이나 방해 금지 모드를 확인해 주세요.';
      });
      $('pnx0').onclick = run($('pnx0'), async () => {
        saveAlarm(await postAlarm({ op: 'off', endpoint: s.endpoint }));
        await s.unsubscribe().catch(() => {});
        await openAlarm();
      });
    } else
      $('pnx2').onclick = run($('pnx2'), async () => {
        if ((await Notification.requestPermission()) !== 'granted')
          throw Error('알림을 허용해야 받을 수 있어요. 다시 눌러 허용을 골라 주세요.');
        const n = await subscribeAlarm(reg, v.key);
        saveAlarm(await postAlarm({ op: 'on', sub: n.toJSON(), time: $('pnt').value }));
        await openAlarm();
        $('pnm').textContent = '켰어요. 매일 ' + formatAmPm(alarm.time) + '에 보내 드릴게요.';
      });
  } catch (e) {
    b.innerHTML = '<p class="err">' + escapeHtml(alarmErrorText(e)) + '</p>';
  }
}

$('pnx').onclick = () => $('pnd').close();

$('pnd').onclick = (e) => {
  if (e.target === $('pnd')) $('pnd').close();
};

// 브라우저가 알림 주소를 바꿨을 수 있어, 켜 둔 기기는 열 때마다 맞춰 둡니다.
if (
  window.CLOUD &&
  alarm.on &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  Notification.permission === 'granted'
)
  (async () => {
    const reg = await registerWorker();
    const s = await reg.pushManager.getSubscription();
    const v = await postAlarm({ op: 'get', endpoint: s?.endpoint });
    if (v.on) return saveAlarm(v);
    const n = await subscribeAlarm(reg, v.key);
    saveAlarm(await postAlarm({ op: 'on', sub: n.toJSON() }));
  })().catch(() => {});
