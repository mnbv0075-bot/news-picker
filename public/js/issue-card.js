// 이슈 카드: 왼쪽은 넘기기, 오른쪽은 담기. 넘긴 기록과 담은 카드는 이 기기에 남습니다.

// 이 기기에 저장한 목록을 읽습니다.
const readList = (k) => {
  try {
    return JSON.parse(setting(k) || '[]');
  } catch {
    return [];
  }
};

let likedCards = readList('liked'); // 담은 카드
let passedCards = readList('passed'); // 넘긴 카드의 id
let lastCard = null; // 되돌리기에 쓸 마지막 카드
let cardFlying = false; // 카드가 날아가는 중인지

// 이슈나 뉴스를 카드 모양의 자료로 바꿉니다.
const toCard = (g) =>
  g.items
    ? {
        id: g.id,
        ref: coverNews(g)?.id,
        title: g.title,
        image: coverNews(g)?.image,
        by: g.outlets.length + '개 매체가 다룬 이슈',
        text: ((x) => (x ? (x.region === 'kr' ? x.desc : autoTranslate && x.kod) || '' : ''))(coverNews(g)),
        url: coverNews(g)?.url,
      }
    : {
        id: g.id,
        ref: g.id,
        title: titleOf(g),
        image: g.image,
        by: g.name + ' ' + timeAgo(g),
        text: g.type === 'video' ? '' : (autoTranslate && g.kod) || (g.region === 'kr' ? g.desc : '') || '',
        url: g.url,
        video: g.type === 'video',
      };

// 아직 보지 않은 카드를 모읍니다. 핫한 이슈가 먼저이고, 그다음은 매체마다 번갈아 넣습니다.
function makeDeck() {
  const no = new Set([...passedCards, ...likedCards.map((c) => c.id), ...likedCards.map((c) => c.ref)]);
  const by = new Map();
  const out = hotData.issues.filter((g) => coverNews(g) && !no.has(g.id)).map(toCard);
  const used = new Set([...hotData.issues.filter((g) => coverNews(g)).map((g) => coverNews(g).id)]);
  for (const x of allNews)
    if (x.image && !x.group && !no.has(x.id) && !used.has(x.id)) {
      const list = by.get(x.source) || [];
      if (list.length < 8) list.push(x);
      by.set(x.source, list);
    }
  for (let i = 0; i < 8; i++) for (const list of by.values()) if (list[i]) out.push(toCard(list[i]));
  return out;
}

// 카드 한 장.
const cardHtml = (c, top) =>
  '<article class="cd ' +
  (top ? 'top' : '') +
  '" ' +
  (top ? '' : 'aria-hidden="true"') +
  '><img src="' +
  escapeHtml(c.image) +
  '" alt="" draggable="false" referrerpolicy="no-referrer"><span class="st1">담기</span><span class="st0">넘기기</span><div class="ct"><small>' +
  escapeHtml(c.by) +
  (c.video ? ', 영상' : '') +
  '</small><h3>' +
  escapeHtml(c.title) +
  '</h3>' +
  (c.text ? '<p>' + escapeHtml(c.text) + '</p>' : '') +
  '</div></article>';

// 카드 화면. 밀기, 단추, 키보드도 여기에서 처리합니다.
function drawCards() {
  $('more').hidden = true;
  drawSelectBar();
  const list = $('list');
  if (cardTab === 'like') {
    $('when').textContent = likedCards.length ? '마음에 들어서 담은 카드예요. 누르면 볼 수 있어요.' : '';
    list.innerHTML =
      likedCards
        .map(
          (c) =>
            '<div class="r ' +
            (currentId === c.id ? 'on' : '') +
            '" data-k="' +
            escapeHtml(c.id) +
            '"><div class="x"><button>' +
            escapeHtml(c.title) +
            '</button><small>' +
            escapeHtml(c.by) +
            '</small></div>' +
            thumbnailHtml(c.video ? { ...c, type: 'video' } : c) +
            '<button class="del" data-del="' +
            escapeHtml(c.id) +
            '" aria-label="빼기: ' +
            escapeHtml(c.title) +
            '">빼기</button></div>',
        )
        .join('') || '<p class="hd meta">아직 담은 카드가 없어요. 카드를 오른쪽으로 밀어 담아 보세요.</p>';
    removeBrokenImages(list);
    return;
  }
  const D = makeDeck();
  $('when').textContent = '오른쪽으로 밀면 담고, 왼쪽으로 밀면 넘겨요. 누르면 바로 볼 수 있어요.';
  list.innerHTML = D.length
    ? '<div class="dk" id="dk" tabindex="0" role="group" aria-label="이슈 카드. 왼쪽 화살표는 넘기기, 오른쪽 화살표는 담기, 엔터는 보기">' +
      D.slice(0, 2)
        .reverse()
        .map((c, i, a) => cardHtml(c, i === a.length - 1))
        .join('') +
      '</div><div class="cb"><button id="cu" ' +
      (lastCard ? '' : 'disabled') +
      '>되돌리기</button><button id="c0">넘기기</button><button id="c1" class="k">담기</button></div>'
    : '<p class="hd meta">' +
      (updatedAt ? '볼 카드를 모두 넘겼어요. 새 뉴스가 오면 다시 채워져요.' : '카드를 준비하고 있어요.') +
      '</p>' +
      (passedCards.length ? '<button id="cr" style="margin:0 14px">넘긴 카드 다시 보기</button>' : '');
  if ($('cr'))
    $('cr').onclick = () => {
      passedCards = [];
      setting('passed', '[]');
      lastCard = null;
      drawCards();
    };
  if (!D.length) return;
  const el = $('dk').querySelector('.top');
  const c = D[0];
  for (const im of $('dk').querySelectorAll('img'))
    im.onerror = () => {
      if (im.closest('.top')) {
        passedCards = [...passedCards, c.id].slice(-1500);
        setting('passed', JSON.stringify(passedCards));
        if (currentTab === 'cd' && cardTab === 'deck' && !cardFlying) drawCards();
      } else im.remove();
    };
  const fly = (yes) => {
    if (cardFlying) return;
    cardFlying = true;
    el.style.transition = 'transform .28s ease-out,opacity .28s';
    el.classList.add(yes ? 'yes' : 'no');
    el.style.setProperty('--o', 1);
    el.style.transform = 'translateX(' + (yes ? 130 : -130) + '%) rotate(' + (yes ? 18 : -18) + 'deg)';
    el.style.opacity = 0;
    setTimeout(
      () => {
        cardFlying = false;
        const foc = document.activeElement?.id;
        lastCard = { c, yes };
        if (yes) {
          likedCards = [c, ...likedCards].slice(0, 200);
          setting('liked', JSON.stringify(likedCards));
        } else {
          passedCards = [...passedCards, c.id].slice(-1500);
          setting('passed', JSON.stringify(passedCards));
        }
        if (currentTab === 'cd') {
          drawScreen();
          if (foc && $(foc)) $(foc).focus({ preventScroll: true });
        }
      },
      matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 260,
    );
  };
  $('c0').onclick = () => fly(false);
  $('c1').onclick = () => fly(true);
  $('cu').onclick = () => {
    const l = lastCard;
    if (!l || cardFlying) return;
    if (l.yes) {
      likedCards = likedCards.filter((x) => x.id !== l.c.id);
      setting('liked', JSON.stringify(likedCards));
    } else {
      passedCards = passedCards.filter((x) => x !== l.c.id);
      setting('passed', JSON.stringify(passedCards));
    }
    lastCard = null;
    drawScreen();
  };
  $('dk').onkeydown = (e) => {
    if (e.key === 'ArrowLeft') fly(false);
    else if (e.key === 'ArrowRight') fly(true);
    else if (e.key === 'Enter') openCard(c);
    else return;
    e.preventDefault();
  };
  let x0 = 0;
  let y0 = 0;
  let dx = 0;
  let id = null;
  let t0 = 0;
  const mv = () => {
    el.style.transform = 'translateX(' + dx + 'px) rotate(' + dx / 22 + 'deg)';
    el.classList.toggle('yes', dx > 0);
    el.classList.toggle('no', dx < 0);
    el.style.setProperty('--o', Math.min(1, Math.abs(dx) / 90));
  };
  el.onpointerdown = (e) => {
    if (cardFlying || e.button) return;
    id = e.pointerId;
    x0 = e.clientX;
    y0 = e.clientY;
    dx = 0;
    t0 = Date.now();
    el.setPointerCapture(id);
    el.style.transition = 'none';
  };
  el.onpointermove = (e) => {
    if (e.pointerId !== id) return;
    dx = e.clientX - x0;
    mv();
  };
  const reset = () => {
    el.style.transition = 'transform .2s';
    dx = 0;
    mv();
  };
  el.onpointerup = (e) => {
    if (e.pointerId !== id) return;
    id = null;
    const v = Math.abs(dx) / (Date.now() - t0 + 1);
    if (Math.abs(dx) > 90 || (Math.abs(dx) > 40 && v > 0.5)) fly(dx > 0);
    else {
      const tap = Math.abs(dx) < 6 && Math.abs(e.clientY - y0) < 6;
      reset();
      if (tap) openCard(c);
    }
  };
  el.onpointercancel = () => {
    id = null;
    reset();
  };
}

// 카드에 담긴 뉴스를 엽니다.
function openCard(c) {
  if (c.id && findIssue(c.id)) goTo(c.id);
  else if (knownNews.has(c.ref)) goTo(c.ref);
  else if (/^https:/.test(c.url || '')) openNewTab(c.url);
}

// 새 탭에서 주소를 엽니다.
const openNewTab = (u) => window.open(u, '_blank', 'noopener');
