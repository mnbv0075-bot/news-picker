// 밝은 화면과 어두운 화면.

// 지금 어두운 화면인지 봅니다.
const isDark = () => document.documentElement.dataset.theme === 'dark';

// 화면 색 단추의 글자를 바꿉니다.
const drawThemeButton = () => {
  $('theme').textContent = isDark() ? '밝게' : '어둡게';
  $('theme').setAttribute('aria-label', isDark() ? '밝은 화면으로 바꾸기' : '어두운 화면으로 바꾸기');
};

$('theme').onclick = () => {
  const v = isDark() ? 'light' : 'dark';
  if (v === 'dark') document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
  setting('theme', v);
  drawThemeButton();
  for (const f of document.querySelectorAll('.tv')) {
    const n = f.cloneNode();
    n.src = chartUrl(f.dataset.w, JSON.parse(f.dataset.c));
    f.replaceWith(n);
  }
};

drawThemeButton();
