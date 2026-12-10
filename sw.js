// 신동탄간호학원 Service Worker
// 캐시 버전 — CSS/JS/공통 HTML 변경 시 숫자를 올려주세요
const CACHE_VER = 'sdn-sw-v33';

// 설치 시 즉시 캐시할 핵심 파일
const PRECACHE = [
  './style.css',
  './common-pages.css',
  './script.js',
  './supabase-config.js',
  './site-branding.js',
  './header.html',
  './footer.html',
  './page-hero.html',
  './shindongtan/resource/logo.png',
];

// ── 설치: 핵심 파일 사전 캐시 ──────────────────────────────
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_VER)
      .then(cache => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

// ── 활성화: 구버전 캐시 정리 ────────────────────────────────
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE_VER).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// ── fetch: 요청 유형별 캐시 전략 ────────────────────────────
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // 외부 API / CDN은 서비스 워커 통과 (브라우저 기본 처리)
  if (
    url.hostname.includes('supabase.co') ||
    url.hostname.includes('supabase.io') ||
    url.hostname.includes('jsdelivr.net') ||
    url.hostname.includes('cdnjs.cloudflare.com') ||
    url.hostname.includes('fonts.googleapis.com') ||
    url.hostname.includes('fonts.gstatic.com') ||
    url.hostname.includes('unpkg.com') ||
    url.hostname.includes('openstreetmap.org')
  ) return;

  // GET 요청만 처리
  if (request.method !== 'GET') return;

  // 관리자 화면과 그 미리보기는 캐시를 거치지 않음 (배포 직후 예전 관리자 화면이 보이던 문제)
  const referrer = request.referrer || '';
  if (
    url.pathname.endsWith('/admin.html') ||
    url.searchParams.get('admin-preview') === '1' ||
    referrer.includes('/admin.html') ||
    referrer.includes('admin-preview=1')
  ) return;

  const pathname = url.pathname;

  // ① CSS / JS → Stale-While-Revalidate
  //    (캐시로 즉시 보여주고 백그라운드에서 새 버전을 받아 다음 방문부터 반영.
  //     예전 Cache-First 방식은 캐시 버전을 올리지 않으면 수정 사항이 영영 반영되지 않았음)
  if (pathname.match(/\.(css|js)$/)) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  // ② 이미지 → Cache-First
  if (pathname.match(/\.(png|jpe?g|gif|svg|webp|ico|avif)$/)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // ③ HTML / 공통 컴포넌트 → Stale-While-Revalidate
  //    (캐시를 즉시 보여주고 백그라운드에서 최신 버전으로 업데이트)
  if (pathname.match(/\.html$/) || pathname.endsWith('/')) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }
});

// ── 전략 함수 ────────────────────────────────────────────────

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(CACHE_VER);
    cache.put(request, response.clone());
  }
  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_VER);
  const cached = await cache.match(request);

  const networkFetch = fetch(request).then(response => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  }).catch(() => null);

  return cached || await networkFetch;
}
