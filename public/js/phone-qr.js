// 휴대폰 연결 QR: 닫으면 화면에서 지웁니다.

$('qr').onclick = async () => {
  const d = $('qrd');
  const b = $('qrb');
  b.innerHTML = '<p>QR을 만들고 있어요.</p>';
  d.showModal();
  try {
    const r = await fetch('/api/phone');
    const p = await r.json();
    if (!r.ok) throw Error(p.error);
    b.innerHTML =
      '<div class="qs" role="img" aria-label="휴대폰 연결 QR">' +
      p.svg +
      '</div><p>휴대폰 카메라로 찍으면 바로 열려요. 앱처럼 쓰려면 브라우저 메뉴에서 <b>홈 화면에 추가</b>를 누르세요.</p><details><summary>주소와 암호 직접 넣기</summary><p>' +
      escapeHtml(p.host) +
      '<br><b>' +
      escapeHtml(p.key) +
      '</b></p></details><p class="qw">QR에 접속 암호가 들어 있어요. 다른 사람에게 보여 주지 마세요.</p>';
  } catch (e) {
    b.innerHTML =
      '<p class="err">' +
      escapeHtml(e.message === 'Failed to fetch' ? '서버에 연결하지 못했어요.' : e.message) +
      '</p>';
  }
};

$('qrx').onclick = () => $('qrd').close();

$('qrd').onclick = (e) => {
  if (e.target === $('qrd')) $('qrd').close();
};

$('qrd').onclose = () => {
  $('qrb').innerHTML = '';
};
