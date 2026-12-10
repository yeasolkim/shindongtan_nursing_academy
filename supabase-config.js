// Supabase 설정 파일
// 실제 프로젝트 URL과 API 키로 교체하세요

const SUPABASE_URL = 'https://wihirzfnqrvytzdnmdcc.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndpaGlyemZucXJ2eXR6ZG5tZGNjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTA4MzA0NjcsImV4cCI6MjA2NjQwNjQ2N30.yw2GdaVveCjh41Gia70tuaqbw1M6l8D8YUDztt31G1w';

// supabase 변수명 충돌 방지
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// 데이터베이스 함수들
const db = {
  // 공지사항 관련 함수
  notices: {
    // 모든 공지사항 가져오기
    async getAll() {
      const { data, error } = await supabaseClient
        .from('notices')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data;
    },

    // 목록용: 본문 없이 가볍게 가져오기 (본문에 사진이 들어 있어 전체 조회가 수백 KB)
    async getList() {
      const { data, error } = await supabaseClient
        .from('notices')
        .select('id,title,date,views,created_at,isnotice')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data;
    },

    // 최신 공지사항 N개 가져오기 (홈 화면용, 본문 제외)
    async getLatest(limit = 5) {
      const { data, error } = await supabaseClient
        .from('notices')
        .select('id,title,date,views,created_at,isnotice')
        .order('created_at', { ascending: false })
        .limit(limit);
      
      if (error) throw error;
      return data;
    },

    // 특정 공지사항 가져오기
    async getById(id) {
      const { data, error } = await supabaseClient
        .from('notices')
        .select('*')
        .eq('id', id)
        .single();
      
      if (error) throw error;
      return data;
    },

    // 조회수 증가
    async incrementViews(id) {
      const { data, error } = await supabaseClient
        .from('notices')
        .update({ views: supabaseClient.sql`views + 1` })
        .eq('id', id);
      
      if (error) throw error;
      return data;
    }
  },

  // Q&A 관련 함수
  qa: {
    // 모든 Q&A 가져오기
    async getAll() {
      const { data, error } = await supabaseClient
        .from('qa')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data;
    },

    // 최신 Q&A N개 가져오기
    async getLatest(limit = 7) {
      const { data, error } = await supabaseClient
        .from('qa')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);
      
      if (error) throw error;
      return data;
    }
  },

  // 갤러리 관련 함수
  gallery: {
    // 홈 화면용: 최신 갤러리 N개 (본문 제외)
    async getLatest(limit = 12) {
      const { data, error } = await supabaseClient
        .from('gallery')
        .select('id,title,image,created_at')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) throw error;
      return data;
    },

    // 모든 갤러리 항목 가져오기
    async getAll() {
      const { data, error } = await supabaseClient
        .from('gallery')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data;
    },

    // 조회수 증가
    async incrementViews(id) {
      const { data, error } = await supabaseClient
        .from('gallery')
        .update({ views: supabaseClient.sql`views + 1` })
        .eq('id', id);
      
      if (error) throw error;
      return data;
    }
  },

  // 취업/구인 관련 함수
  jobs: {
    // 모든 구인 정보 가져오기
    async getAll() {
      const { data, error } = await supabaseClient
        .from('jobs')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data;
    },

    // 목록용: 본문 없이 가볍게 가져오기 (본문에 사진이 들어 있어 전체 조회가 1MB 이상)
    async getList() {
      const { data, error } = await supabaseClient
        .from('jobs')
        .select('id,title,views,created_at,isnotice,status,close_date')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return data;
    },

    // 특정 구인 정보 가져오기
    async getById(id) {
      const { data, error } = await supabaseClient
        .from('jobs')
        .select('*')
        .eq('id', id)
        .single();

      if (error) throw error;
      return data;
    },

    // 조회수 증가
    async incrementViews(id) {
      const { data, error } = await supabaseClient
        .from('jobs')
        .update({ views: supabaseClient.sql`views + 1` })
        .eq('id', id);
      
      if (error) throw error;
      return data;
    }
  },

  // 강사진 관련 함수
  instructors: {
    // 모든 강사 정보 가져오기
    async getAll() {
      const { data, error } = await supabaseClient
        .from('instructors')
        .select('*')
        .order('id', { ascending: true });
      
      if (error) throw error;
      return data;
    }
  },

  // 시설(갤러리) 관련 함수
  facilities: {
    // 모든 시설 이미지 가져오기
    async getAll() {
      const { data, error } = await supabaseClient
        .from('facilities')
        .select('*')
        .order('order', { ascending: true });
      if (error) throw error;
      return data;
    }
  }
};

// 전역 객체로 내보내기
window.supabaseClient = supabaseClient;
window.db = db; 
// ── 사이트 로고·파비콘 (관리자 > 로고·아이콘에서 변경) ─────────────────────
// 변경한 이미지 주소는 site_settings 테이블에 저장되고, 마지막 값은 localStorage에 남겨
// 다음 방문 때 깜빡임 없이 바로 적용합니다. 설정이 없으면 기본 logo.png를 그대로 씁니다.
window.SiteBranding = (function () {
  const CACHE_KEY = 'sdn_branding';
  const DEFAULT_LOGO = 'shindongtan/resource/logo.png';

  function readCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY)) || {}; } catch (e) { return {}; }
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

  // root 안의 로고 이미지를 교체하고, 파비콘을 설정합니다.
  function apply(root, settings) {
    const s = settings || readCache();
    if (s.logo) {
      (root || document).querySelectorAll('img[data-site-logo], img[src$="' + DEFAULT_LOGO + '"]').forEach(img => {
        img.setAttribute('data-site-logo', '');
        if (img.getAttribute('src') !== s.logo) img.src = s.logo;
      });
    }
    const icon = s.favicon || s.logo;
    if (icon && document.head.getAttribute('data-icon') !== icon) {
      document.head.setAttribute('data-icon', icon);
      setIcons(icon);
    }
  }

  async function fetchSettings() {
    const { data, error } = await supabaseClient
      .from('site_settings').select('key,value').in('key', ['logo_url', 'favicon_url']);
    if (error) throw error;
    const map = {};
    (data || []).forEach(r => { map[r.key] = r.value; });
    return { logo: map.logo_url || '', favicon: map.favicon_url || '' };
  }

  // 서버에서 최신 값을 가져와 캐시하고 적용합니다.
  async function refresh() {
    try {
      const s = await fetchSettings();
      localStorage.setItem(CACHE_KEY, JSON.stringify(s));
      // 설정이 해제된 경우(기본값 복귀)에는 새로고침 때 기본 로고로 돌아옵니다.
      apply(document, s);
      return s;
    } catch (e) { console.warn('로고 설정을 불러오지 못했습니다:', e); return readCache(); }
  }

  return { apply, refresh, readCache, fetchSettings };
})();
