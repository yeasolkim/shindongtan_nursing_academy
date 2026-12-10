// 사이트 공통: 로고·학원 이름·탭 아이콘·메인 사진·홈 화면 내용 적용
// 모든 공개 페이지와 관리자 페이지에서 script.js / admin.js 보다 먼저 불러옵니다 (defer 순서).
// ── 홈 화면 설정: 로고·학원 이름·파비콘·메인 사진 (관리자 > 홈 화면 관리에서 변경) ──────────
// 값은 site_settings 테이블에 저장되고, 마지막 값은 localStorage에 남겨 다음 방문 때
// 깜빡임 없이 바로 적용합니다. 설정이 없으면 저장소의 기본 이미지를 그대로 씁니다.
// 관리자 미리보기는 window.__sbOverride 로 저장 전 값을 덮어씁니다.
window.SiteBranding = (function () {
  const CACHE_KEY = 'sdn_branding';
  // 공개(anon) 키 — supabase-config.js 와 같은 값. 이 파일은 supabase-config.js 없이도 동작합니다.
  const API_URL = 'https://wihirzfnqrvytzdnmdcc.supabase.co';
  const API_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndpaGlyemZucXJ2eXR6ZG5tZGNjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTA4MzA0NjcsImV4cCI6MjA2NjQwNjQ2N30.yw2GdaVveCjh41Gia70tuaqbw1M6l8D8YUDztt31G1w';
  const DEFAULT_LOGO = 'shindongtan/resource/logo.png';

  function readCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY)) || {}; } catch (e) { return {}; }
  }
  function current(settings) {
    return Object.assign({}, settings || readCache(), window.__sbOverride || {});
  }

  function setIcons(href) {
    document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]').forEach(l => l.remove());
    [['icon', 'image/png'], ['apple-touch-icon', null]].forEach(([rel, type]) => {
      const link = document.createElement('link');
      link.rel = rel;
      if (type) link.type = type;
      link.href = href;
      document.head.appendChild(link);
    });
  }

  // hero: { sizes: [{ w, url }], pos }  → <img class="hero-v2-bg">
  function applyHero(root, hero) {
    const img = (root || document).querySelector('img.hero-v2-bg');
    if (!img) return;
    if (!img.dataset.defaultSrcset) {
      img.dataset.defaultSrc = img.getAttribute('src');
      img.dataset.defaultSrcset = img.getAttribute('srcset') || '';
    }
    const sizes = hero && Array.isArray(hero.sizes) && hero.sizes.length ? hero.sizes : null;
    const srcset = sizes ? sizes.map(x => x.url + ' ' + x.w + 'w').join(', ') : img.dataset.defaultSrcset;
    const src = sizes ? sizes[sizes.length - 1].url : img.dataset.defaultSrc;
    if (img.getAttribute('srcset') !== srcset) img.setAttribute('srcset', srcset);
    if (img.getAttribute('src') !== src) img.setAttribute('src', src);
    img.style.objectPosition = (sizes && hero.pos != null) ? '50% ' + hero.pos + '%' : '';
  }

  // 상단 메뉴 로고 옆 학원 이름 (비어 있으면 숨김)
  function applyLogoText(root, text) {
    text = (text || '').trim();
    (root || document).querySelectorAll('header a.logo, header .logo > a').forEach(a => {
      let span = a.querySelector('.site-logo-text');
      if (!text) { if (span) span.remove(); a.classList.remove('has-logo-text'); return; }
      if (!span) {
        span = document.createElement('span');
        span.className = 'site-logo-text';
        a.appendChild(span);
      }
      if (span.textContent !== text) span.textContent = text;
      a.classList.add('has-logo-text');
    });
  }

  // root 안의 로고·메인 사진을 교체하고, 파비콘을 설정합니다.
  function apply(root, settings) {
    const s = current(settings);
    (root || document).querySelectorAll('img[data-site-logo], img[src$="' + DEFAULT_LOGO + '"]').forEach(img => {
      img.setAttribute('data-site-logo', '');
      const want = s.logo || DEFAULT_LOGO;
      if (img.getAttribute('src') !== want) img.src = want;
    });
    applyHero(root, s.hero);
    applyLogoText(root, s.logoText);
    if (s.home && window.HomeContent) HomeContent.apply(s.home);
    const icon = s.favicon || s.logo;
    if (icon && document.head.getAttribute('data-icon') !== icon) {
      document.head.setAttribute('data-icon', icon);
      setIcons(icon);
    }
  }

  // supabase 라이브러리를 불러오지 않는 페이지도 있어 REST로 직접 조회합니다.
  async function fetchSettings() {
    const keys = ['logo_url', 'favicon_url', 'hero_image', 'logo_text', 'home_content'];
    const res = await fetch(API_URL + '/rest/v1/site_settings?select=key,value&key=in.(' + keys.join(',') + ')', {
      headers: { apikey: API_KEY, Authorization: 'Bearer ' + API_KEY },
    });
    if (!res.ok) throw new Error('site_settings ' + res.status);
    const data = await res.json();
    const map = {};
    (data || []).forEach(r => { map[r.key] = r.value; });
    let hero = null;
    try { hero = map.hero_image ? JSON.parse(map.hero_image) : null; } catch (e) { hero = null; }
    let home = null;
    try { home = map.home_content ? JSON.parse(map.home_content) : null; } catch (e) { home = null; }
    return { logo: map.logo_url || '', favicon: map.favicon_url || '', hero, logoText: map.logo_text || '', home };
  }

  // 서버에서 최신 값을 가져와 캐시하고 적용합니다.
  async function refresh() {
    try {
      const s = await fetchSettings();
      localStorage.setItem(CACHE_KEY, JSON.stringify(s));
      apply(document, s);
      return s;
    } catch (e) { console.warn('홈 화면 설정을 불러오지 못했습니다:', e); return readCache(); }
  }

  return { apply, refresh, readCache, fetchSettings, CACHE_KEY };
})();
