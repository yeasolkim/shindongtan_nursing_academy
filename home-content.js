// 홈 화면 글·버튼·순서 (관리자 > 홈 화면 관리에서 편집)
// site_settings.home_content 에 JSON으로 저장되고, SiteBranding 캐시(localStorage 'sdn_branding'.home)로
// 페이지를 그리기 전에 바로 적용합니다. 저장된 값이 없으면 index.html 의 기본 내용을 그대로 둡니다.
// index.html 에서는 </main> 바로 뒤에서 (defer 없이) 불러옵니다. 관리자 화면도 DEFAULTS 를 쓰려고 불러옵니다.
window.HomeContent = (function () {
  // index.html 기본 내용과 같게 유지하세요.
  const DEFAULTS = {
    order: ['links', 'gallery', 'news', 'social'],
    hidden: [],
    hero: {
      title: '우수훈련기관, 실력으로 입증합니다',
      subtitle: '2024년도 취업률 96.7% 검증된 선택',
      stats: [
        { label: '원장직강 · 실습중심', desc: '20년 경력 원장이 직접 지도' },
        { label: '국비지원 과정', desc: '부담없는 교육비로 취업 준비' },
        { label: '취업률 96.7%', desc: '2024년 검증된 실력' },
      ],
      buttons: [
        { text: '카카오톡 상담', url: 'https://pf.kakao.com/_ExlqgC', style: 'kakao' },
        { text: '모집요강 보기', url: 'recruitment_recruit-info.html', style: 'outline' },
      ],
    },
    links: [
      { icon: 'fa-map-marker-alt', title: '오시는 길', desc: '학원 위치 및 교통편 안내', url: 'academy_location.html' },
      { icon: 'fa-graduation-cap', title: '국비과정 모집', desc: '국민내일배움카드 지원 과정', url: 'recruitment_funding-info.html' },
      { icon: 'fa-phone', title: '전화 상담', desc: '031-8003-2456', url: 'tel:031-8003-2456' },
      { icon: 'fa-comment', title: '카카오톡 상담', desc: '채널 추가 후 메시지 문의', url: 'https://pf.kakao.com/_ExlqgC' },
    ],
    gallery: { title: '갤러리', subtitle: '학원의 생생한 순간들을 만나보세요' },
    news: { title: '최신 소식', subtitle: '공지사항, 자주 묻는 질문, 구인정보를 한눈에 확인하세요' },
    social: {
      title: '더 많은 정보를 원하시나요?',
      subtitle: '다양한 채널에서 최신 소식과 유용한 정보를 받아보세요',
      items: [
        { type: 'kakao', name: '카카오톡', url: 'https://pf.kakao.com/_ExlqgC' },
        { type: 'instagram', name: '인스타그램', url: 'https://www.instagram.com/ok1004.co.kr/' },
        { type: 'cafe', name: '네이버카페', url: 'https://cafe.naver.com/shindongtannrs' },
        { type: 'blog', name: '네이버블로그', url: 'https://blog.naver.com/nurse8003' },
      ],
    },
  };

  const SECTION_NAMES = { links: '바로가기 카드', gallery: '갤러리', news: '최신 소식', social: 'SNS 바로가기' };

  // 바로가기 카드 아이콘 (Font Awesome 6 solid)
  const ICONS = [
    ['fa-map-marker-alt', '위치'], ['fa-graduation-cap', '졸업모자'], ['fa-phone', '전화'], ['fa-comment', '말풍선'],
    ['fa-comments', '상담'], ['fa-book-open', '책'], ['fa-calendar-alt', '달력'], ['fa-hospital', '병원'],
    ['fa-user-nurse', '간호사'], ['fa-users', '사람들'], ['fa-file-alt', '서류'], ['fa-won-sign', '원화'],
    ['fa-question-circle', '물음표'], ['fa-bullhorn', '공지'], ['fa-briefcase', '취업'], ['fa-certificate', '자격증'],
    ['fa-heart', '하트'], ['fa-star', '별'], ['fa-clock', '시계'], ['fa-link', '링크'],
  ];

  // SNS 종류: 아이콘·색 (style.css .social-link-card.<type>)
  const SOCIAL_TYPES = {
    kakao: { label: '카카오톡', icon: 'fas fa-comment' },
    instagram: { label: '인스타그램', icon: 'fab fa-instagram' },
    cafe: { label: '네이버카페', icon: 'fas fa-comment-dots' },
    blog: { label: '네이버블로그', icon: 'fas fa-pencil-alt' },
    youtube: { label: '유튜브', icon: 'fab fa-youtube' },
    etc: { label: '기타 링크', icon: 'fas fa-link' },
  };

  // 허용하는 링크: 사이트 안 페이지, http(s), tel:, mailto:, #
  function safeUrl(url) {
    url = String(url || '').trim();
    if (!url) return '#';
    if (/^(https?:|tel:|mailto:)/i.test(url)) return url;
    if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return '#'; // javascript: 등은 막음
    return url;
  }
  const isExternal = url => /^https?:/i.test(url) && !/^https?:\/\/(www\.)?ok1004\.co\.kr/i.test(url);

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function icon(cls) {
    const i = el('i', cls);
    i.setAttribute('aria-hidden', 'true');
    return i;
  }
  function setLink(a, url) {
    const href = safeUrl(url);
    a.setAttribute('href', href);
    if (isExternal(href)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    else { a.removeAttribute('target'); a.removeAttribute('rel'); }
  }
  function setText(node, text) {
    if (!node || text == null) return;
    node.textContent = text;
    node.hidden = !String(text).trim();
  }

  function section(name) { return document.querySelector('[data-home-section="' + name + '"]'); }

  function applyHero(h) {
    const sec = section('hero');
    if (!sec || !h) return;
    setText(sec.querySelector('.hero-v2-title'), h.title);
    setText(sec.querySelector('.hero-v2-subtitle'), h.subtitle);

    if (Array.isArray(h.stats)) {
      const box = sec.querySelector('.feature-stats');
      const stats = h.stats.filter(s => s && (String(s.label || '').trim() || String(s.desc || '').trim()));
      box.textContent = '';
      stats.forEach((s, i) => {
        if (i) { const d = el('span', 'feature-divider'); d.setAttribute('aria-hidden', 'true'); box.appendChild(d); }
        const st = el('div', 'feature-stat');
        st.appendChild(el('p', 'stat-label', s.label || ''));
        st.appendChild(el('p', 'stat-desc', s.desc || ''));
        box.appendChild(st);
      });
      box.hidden = !stats.length;
    }

    if (Array.isArray(h.buttons)) {
      const box = sec.querySelector('.hero-v2-actions');
      const btns = h.buttons.filter(b => b && String(b.text || '').trim());
      box.textContent = '';
      btns.forEach(b => {
        const style = b.style === 'kakao' ? 'kakao' : 'outline';
        const a = el('a', 'hero-btn hero-btn-' + style);
        setLink(a, b.url);
        if (style === 'kakao') { a.appendChild(icon('fas fa-comment')); a.appendChild(document.createTextNode(' ' + b.text)); }
        else { a.appendChild(document.createTextNode(b.text + ' ')); a.appendChild(icon('fas fa-arrow-right')); }
        box.appendChild(a);
      });
      box.hidden = !btns.length;
    }
  }

  function applyLinks(list) {
    const sec = section('links');
    if (!sec || !Array.isArray(list)) return;
    const grid = sec.querySelector('.info-links-grid');
    grid.textContent = '';
    list.filter(c => c && String(c.title || '').trim()).forEach(c => {
      const a = el('a', 'info-link-card');
      setLink(a, c.url);
      const ic = el('div', 'info-link-icon');
      ic.appendChild(el('i', 'fas ' + (/^fa-[a-z0-9-]+$/.test(c.icon) ? c.icon : 'fa-link')));
      const tx = el('div', 'info-link-text');
      tx.appendChild(el('h4', null, c.title));
      if (String(c.desc || '').trim()) tx.appendChild(el('p', null, c.desc));
      a.appendChild(ic); a.appendChild(tx);
      grid.appendChild(a);
    });
    grid.style.setProperty('--info-cols', Math.max(1, Math.min(4, grid.children.length)));
  }

  function applyHeading(name, h, titleSel, subSel) {
    const sec = section(name);
    if (!sec || !h) return;
    setText(sec.querySelector(titleSel), h.title);
    setText(sec.querySelector(subSel), h.subtitle);
  }

  function applySocial(s) {
    const sec = section('social');
    if (!sec || !s) return;
    applyHeading('social', s, '.section-title', '.section-subtitle');
    if (!Array.isArray(s.items)) return;
    const grid = sec.querySelector('.social-links-grid');
    grid.textContent = '';
    s.items.filter(it => it && String(it.name || '').trim()).forEach(it => {
      const type = SOCIAL_TYPES[it.type] ? it.type : 'etc';
      const a = el('a', 'social-link-card ' + type);
      setLink(a, it.url);
      a.setAttribute('aria-label', it.name + (a.target === '_blank' ? ' (새 탭에서 열림)' : ''));
      const inner = el('span', 'social-link-inner');
      inner.appendChild(icon(SOCIAL_TYPES[type].icon));
      inner.appendChild(el('span', null, it.name));
      a.appendChild(inner);
      grid.appendChild(a);
    });
  }

  function applyOrder(c) {
    const hero = section('hero');
    if (!hero) return;
    const parent = hero.parentNode;
    const order = Array.isArray(c.order) ? c.order.filter(n => SECTION_NAMES[n]) : DEFAULTS.order;
    // 빠진 구역은 기본 순서대로 뒤에 붙임
    DEFAULTS.order.forEach(n => { if (order.indexOf(n) < 0) order.push(n); });
    let prev = hero;
    order.forEach(n => {
      const sec = section(n);
      if (!sec) return;
      if (prev.nextElementSibling !== sec) parent.insertBefore(sec, prev.nextElementSibling);
      prev = sec;
    });
    const hidden = Array.isArray(c.hidden) ? c.hidden : [];
    // hidden 속성은 다른 스크립트(갤러리 사진 없음 등)도 쓰므로 별도 표시로 숨김
    Object.keys(SECTION_NAMES).forEach(n => { const sec = section(n); if (sec) sec.toggleAttribute('data-home-hidden', hidden.indexOf(n) >= 0); });
  }

  let lastKey = null;
  function apply(c) {
    if (!c || typeof c !== 'object' || !section('hero')) return;
    const key = JSON.stringify(c);
    if (key === lastKey) return; // 같은 내용이면 다시 그리지 않음
    lastKey = key;
    try {
      applyHero(c.hero);
      applyLinks(c.links);
      applyHeading('gallery', c.gallery, '.community-preview-title', '.community-preview-subtitle');
      applyHeading('news', c.news, '.community-preview-title', '.community-preview-subtitle');
      applySocial(c.social);
      applyOrder(c);
    } catch (e) { console.warn('홈 화면 내용 적용 실패:', e); }
  }

  // 페이지를 그리기 전에 캐시된 값 적용
  try {
    const cached = (JSON.parse(localStorage.getItem('sdn_branding')) || {}).home;
    if (cached) apply(cached);
  } catch (e) {}

  return { apply, DEFAULTS, SECTION_NAMES, ICONS, SOCIAL_TYPES, safeUrl };
})();
