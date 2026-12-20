// 신동탄간호학원 웹사이트 JavaScript

// ── Service Worker 등록 (정적 자산 캐싱 → 모바일 재방문 속도 개선) ──
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { scope: './' })
    .catch(() => {});
}

// =============================================================================
// 0. 유틸리티 함수
// =============================================================================

/**
 * Quill 에디터 HTML을 안전하게 살균(sanitize)합니다.
 * <script>, 이벤트 핸들러, javascript: URL 등 XSS 위험 요소를 제거합니다.
 */
function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function htmlToText(html) {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(String(html).replace(/<(br|\/p|\/div|\/li)[^>]*>/gi, ' $&'), 'text/html');
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}

function sanitizeRichText(html) {
  if (!html) return '';
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  // 위험 태그 제거
  tmp.querySelectorAll('script, iframe, object, embed, form, input, button').forEach(el => el.remove());
  // 위험 속성 제거 (이벤트 핸들러, javascript: URL)
  tmp.querySelectorAll('*').forEach(el => {
    Array.from(el.attributes).forEach(attr => {
      if (/^on/i.test(attr.name) || /javascript:/i.test(attr.value)) {
        el.removeAttribute(attr.name);
      }
    });
  });
  return tmp.innerHTML;
}

// =============================================================================
// I. 복사 방지 기능
// =============================================================================

/**
 * 복사 방지 기능을 초기화합니다.
 * 관리자 페이지에서는 적용하지 않습니다.
 */
function initCopyProtection() {
  // 관리자 페이지인지 확인
  const currentPage = getCurrentPage();
  if (currentPage === 'admin.html') {
    return; // 관리자 페이지에서는 복사 방지 기능을 적용하지 않음
  }

  // 페이지에 data-page 속성 추가 (CSS 선택자용)
  document.body.setAttribute('data-page', currentPage);

  // 1. 우클릭 컨텍스트 메뉴 비활성화
  document.addEventListener('contextmenu', function(e) {
    e.preventDefault();
    return false;
  });

  // 2. 키보드 단축키 차단 (Ctrl+C, Ctrl+A, Ctrl+X, Ctrl+V, F12, Ctrl+Shift+I, Ctrl+U)
  document.addEventListener('keydown', function(e) {
    // Ctrl+C (복사)
    if (e.ctrlKey && e.key === 'c') {
      e.preventDefault();
      showCopyProtectionMessage('복사가 차단되었습니다.');
      return false;
    }
    // Ctrl+A (전체 선택)
    if (e.ctrlKey && e.key === 'a') {
      e.preventDefault();
      showCopyProtectionMessage('전체 선택이 차단되었습니다.');
      return false;
    }
    // Ctrl+X (잘라내기)
    if (e.ctrlKey && e.key === 'x') {
      e.preventDefault();
      showCopyProtectionMessage('잘라내기가 차단되었습니다.');
      return false;
    }
    // Ctrl+V (붙여넣기) - 입력 필드에서는 허용
    if (e.ctrlKey && e.key === 'v') {
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable) return;
      e.preventDefault();
      showCopyProtectionMessage('붙여넣기가 차단되었습니다.');
      return false;
    }
    // F12 (개발자 도구)
    if (e.key === 'F12') {
      e.preventDefault();
      showCopyProtectionMessage('개발자 도구가 차단되었습니다.');
      return false;
    }
    // Ctrl+Shift+I (개발자 도구)
    if (e.ctrlKey && e.shiftKey && e.key === 'I') {
      e.preventDefault();
      showCopyProtectionMessage('개발자 도구가 차단되었습니다.');
      return false;
    }
    // Ctrl+U (소스 보기)
    if (e.ctrlKey && e.key === 'u') {
      e.preventDefault();
      showCopyProtectionMessage('소스 보기가 차단되었습니다.');
      return false;
    }
  });

  // 3. 드래그 이벤트 차단
  document.addEventListener('dragstart', function(e) {
    e.preventDefault();
    return false;
  });

  // 4. 선택 이벤트 차단
  document.addEventListener('selectstart', function(e) {
    e.preventDefault();
    return false;
  });

  // 5. 복사 이벤트 차단
  document.addEventListener('copy', function(e) {
    e.preventDefault();
    showCopyProtectionMessage('복사가 차단되었습니다.');
    return false;
  });

  // 6. 잘라내기 이벤트 차단
  document.addEventListener('cut', function(e) {
    e.preventDefault();
    showCopyProtectionMessage('잘라내기가 차단되었습니다.');
    return false;
  });

  // 7. 붙여넣기 이벤트 차단 (입력 필드 제외)
  document.addEventListener('paste', function(e) {
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable) return;
    e.preventDefault();
    showCopyProtectionMessage('붙여넣기가 차단되었습니다.');
    return false;
  });

  // 8. 더블클릭 이벤트 차단 (텍스트 선택 방지)
  document.addEventListener('dblclick', function(e) {
    e.preventDefault();
    return false;
  });

  console.log('복사 방지 기능이 활성화되었습니다. (관리자 페이지 제외)');
}

/**
 * 복사 방지 메시지를 표시합니다.
 * @param {string} message - 표시할 메시지
 */
function showCopyProtectionMessage(message) {
  // 기존 메시지가 있다면 제거
  const existingMessage = document.getElementById('copy-protection-message');
  if (existingMessage) {
    existingMessage.remove();
  }

  // 새 메시지 생성
  const messageElement = document.createElement('div');
  messageElement.id = 'copy-protection-message';
  messageElement.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    background: #ff4757;
    color: white;
    padding: 12px 20px;
    border-radius: 8px;
    font-size: 14px;
    font-weight: 600;
    z-index: 10000;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    animation: slideInRight 0.3s ease-out;
    max-width: 300px;
    word-wrap: break-word;
  `;
  messageElement.textContent = message;

  // 애니메이션 CSS 추가
  if (!document.getElementById('copy-protection-styles')) {
    const styleElement = document.createElement('style');
    styleElement.id = 'copy-protection-styles';
    styleElement.textContent = `
      @keyframes slideInRight {
        from {
          transform: translateX(100%);
          opacity: 0;
        }
        to {
          transform: translateX(0);
          opacity: 1;
        }
      }
      @keyframes slideOutRight {
        from {
          transform: translateX(0);
          opacity: 1;
        }
        to {
          transform: translateX(100%);
          opacity: 0;
        }
      }
    `;
    document.head.appendChild(styleElement);
  }

  // 메시지를 페이지에 추가
  document.body.appendChild(messageElement);

  // 3초 후 메시지 제거
  setTimeout(() => {
    if (messageElement.parentNode) {
      messageElement.style.animation = 'slideOutRight 0.3s ease-out';
      setTimeout(() => {
        if (messageElement.parentNode) {
          messageElement.remove();
        }
      }, 300);
    }
  }, 3000);
}

// =============================================================================
// II. 유틸리티 함수
// =============================================================================

/**
 * 현재 페이지의 파일명을 반환합니다. (예: "index.html")
 * @returns {string} 현재 페이지 파일명
 */
function getCurrentPage() {
  const path = window.location.pathname;
  const filename = path.split('/').pop();
  return filename || 'index.html';
}

/**
 * UTC 날짜를 한국 시간으로 변환하여 YYYY-MM-DD 형식으로 반환합니다.
 * @param {string} utcDateStr - UTC 날짜 문자열
 * @returns {string} 한국 시간 기준 날짜 (YYYY-MM-DD)
 */
function formatKoreaDate(utcDateStr) {
  if (!utcDateStr) return '';
  const date = new Date(utcDateStr);
  if (isNaN(date.getTime())) return '';
  // 방문자 브라우저의 시간대와 무관하게 한국 시간 기준 날짜로 표시
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date);
  const get = type => (parts.find(p => p.type === type) || {}).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/**
 * HTML 컴포넌트를 비동기적으로 로드하여 페이지에 삽입합니다.
 * @param {string} selector - 콘텐츠를 삽입할 요소의 CSS 셀렉터
 * @param {string} url - 로드할 HTML 파일의 URL
 * @param {function} [callback] - 로드 완료 후 실행할 콜백 함수
 */
function hidePageLoader() {
  const loader = document.getElementById('page-loader');
  if (!loader) return;
  loader.classList.add('hide');
  setTimeout(() => loader.remove(), 380);
}

function showPageLoader() {
  let loader = document.getElementById('page-loader');
  if (loader) {
    loader.classList.remove('hide');
    return;
  }
  loader = document.createElement('div');
  loader.id = 'page-loader';
  loader.setAttribute('aria-hidden', 'true');
  loader.innerHTML =
    '<div class="loader-wrap">' +
    '<div class="loader-rings"><span></span><span></span><span></span><div class="loader-dot"></div></div>' +
    '<p class="loader-brand">신동탄간호학원</p>' +
    '</div>';
  document.body.insertBefore(loader, document.body.firstChild);
}

// 컴포넌트 캐시 버전 — header.html/footer.html/page-hero.html 수정 시 값을 변경하세요
const COMP_CACHE_VER = 'sdn_v3';

async function loadComponent(selector, url, callback) {
  const element = document.querySelector(selector);
  if (!element) return;

  // sessionStorage 캐시 확인 → 캐시 히트 시 네트워크 요청 없이 즉시 렌더링
  const cacheKey = `${COMP_CACHE_VER}_${url}`;
  const cached = sessionStorage.getItem(cacheKey);
  if (cached) {
    element.innerHTML = cached;
    if (window.SiteBranding) SiteBranding.apply(element);
    if (callback) callback();
    return;
  }

  try {
    const response = await fetch(url);
    if (response.ok) {
      const html = await response.text();
      try { sessionStorage.setItem(cacheKey, html); } catch(e) {}
      element.innerHTML = html;
      if (window.SiteBranding) SiteBranding.apply(element);
      if (callback) callback();
    } else {
      console.error(`'${url}' 파일 로드 실패:`, response.statusText);
      if (selector.includes('header')) {
        element.innerHTML = getDefaultHeader();
      } else if (selector.includes('footer')) {
        element.innerHTML = getDefaultFooter();
      }
    }
  } catch (error) {
    console.error(`'${url}' 파일 로드 중 오류 발생:`, error);
    if (selector.includes('header')) {
      element.innerHTML = getDefaultHeader();
    } else if (selector.includes('footer')) {
      element.innerHTML = getDefaultFooter();
    }
  }
}

/**
 * 기본 헤더 HTML을 반환합니다.
 */
function getDefaultHeader() {
  return `
    <div class="header-top">
      <div class="container">
        <div class="header-top-left">
          <span><i class="fas fa-phone"></i> 031-8003-2456</span>
          <span><i class="fas fa-envelope"></i> nurse8003@naver.com</span>
        </div>
        <div class="header-top-right">
          <a href="https://pf.kakao.com/_ExlqgC" target="_blank" rel="noopener noreferrer">
            <i class="fas fa-comment"></i> 카카오톡 상담
          </a>
        </div>
      </div>
    </div>
    <div class="header-main">
      <div class="container">
        <div class="logo">
          <a href="index.html">
            <img src="shindongtan/resource/logo.png" alt="신동탄간호학원">
          </a>
        </div>
        <nav class="main-menu">
          <ul>
            <li class="menu-item">
              <a href="#" class="menu-link">학원소개</a>
              <div class="submenu">
                <a href="academy_introduction.html">인사말</a>
                <a href="academy_history.html">연혁</a>
                <a href="academy_instructors.html">강사진</a>
                <a href="academy_facilities.html">시설안내</a>
                <a href="academy_location.html">오시는 길</a>
              </div>
            </li>
            <li class="menu-item">
              <a href="#" class="menu-link">교육안내</a>
              <div class="submenu">
                <a href="education_course-nursing-assistant.html">간호조무사 교육과정</a>
                <a href="education_course-coordinator.html">병원코디네이터</a>
                <a href="education_course-psychological-counselor.html">심리상담사</a>
                <a href="education_course-hospital-companion.html">병원동행 매니저</a>
                <a href="education_course-insurance-evaluation.html">보험심사평가사 2급</a>
                <a href="education_course-efr.html">EFR</a>
                <a href="education_course-exam-info.html">국가시험 안내</a>
              </div>
            </li>
            <li class="menu-item">
              <a href="#" class="menu-link">모집안내</a>
              <div class="submenu">
                <a href="recruitment_recruit-info.html">모집안내</a>
                <a href="recruitment_funding-info.html">국비지원안내</a>
              </div>
            </li>
            <li class="menu-item">
              <a href="#" class="menu-link">취업/진학</a>
              <div class="submenu">
                <a href="job_info.html">진학</a>
                <a href="job_employment.html">취업(협력기관)</a>
              </div>
            </li>
            <li class="menu-item">
              <a href="#" class="menu-link">커뮤니티</a>
              <div class="submenu">
                <a href="community_notice.html">공지사항</a>
                <a href="community_qa.html">Q&A</a>
                <a href="community_gallery.html">갤러리</a>
                <a href="community_gallery_detail.html">갤러리 상세</a>
                <a href="community_jobs.html">취업/구인</a>
              </div>
            </li>
          </ul>
        </nav>
        <div class="mobile-menu-toggle">
          <span></span>
          <span></span>
          <span></span>
        </div>
      </div>
    </div>
  `;
}

/**
 * 기본 푸터 HTML을 반환합니다.
 */
function getDefaultFooter() {
  return `
    <div class="footer-content">
      <div class="container">
        <div class="footer-section">
          <h4>신동탄간호학원</h4>
          <p>경기도 화성시 메타폴리스로 38 (반송동)<br>천년프라자 401호</p>
          <p>전화: 031-8003-2456<br>이메일: nurse8003@naver.com</p>
        </div>
        <div class="footer-section">
          <h4>교육과정</h4>
          <ul>
            <li><a href="education_course-nursing-assistant.html">간호조무사</a></li>
            <li><a href="education_course-coordinator.html">병원코디네이터</a></li>
            <li><a href="education_course-psychological-counselor.html">심리상담사</a></li>
            <li><a href="education_course-efr.html">EFR</a></li>
          </ul>
        </div>
        <div class="footer-section">
          <h4>바로가기</h4>
          <ul>
            <li><a href="academy_location.html">오시는 길</a></li>
            <li><a href="recruitment_funding-info.html">국비지원</a></li>
            <li><a href="community_notice.html">공지사항</a></li>
            <li><a href="community_qa.html">Q&A</a></li>
          </ul>
        </div>
        <div class="footer-section">
          <h4>소셜미디어</h4>
          <div class="social-links">
            <a href="https://pf.kakao.com/_ExlqgC" target="_blank" rel="noopener noreferrer">
              <i class="fas fa-comment"></i>
            </a>
            <a href="https://www.instagram.com/ok1004.co.kr/" target="_blank" rel="noopener noreferrer">
              <i class="fab fa-instagram"></i>
            </a>
            <a href="https://cafe.naver.com/shindongtannrs" target="_blank" rel="noopener noreferrer">
              <i class="fas fa-coffee"></i>
            </a>
          </div>
        </div>
      </div>
    </div>
    <div class="footer-bottom">
      <div class="container">
        <p>&copy; 2024 신동탄간호학원. All rights reserved.</p>
      </div>
    </div>
  `;
}

/**
 * Supabase에서 조회수를 증가시키는 함수
 * DB에 anon 쓰기 잠금(RLS)이 적용된 뒤에는 일반 방문자가 직접 UPDATE할 수 없으므로,
 * 조회수만 1 올려 주는 서버 함수 increment_view_count()를 부릅니다.
 * (그 함수가 아직 설치되지 않은 경우에는 예전 방식으로 직접 업데이트를 시도합니다.)
 * @param {string} tableName - 테이블 이름 (jobs, notices, gallery)
 * @param {number} postId - 게시물 ID
 */
async function incrementViewCount(tableName, postId) {
  try {
    // 1) 우선 서버 함수(SECURITY DEFINER)로 조회수 1 증가
    const { data: newViews, error: rpcError } = await window.supabaseClient
      .rpc('increment_view_count', { p_table: tableName, p_id: postId });

    if (!rpcError) {
      console.log(`${tableName} ID ${postId} 조회수 증가: ${newViews}`);
      return;
    }

    // 2) 함수가 아직 없을 때(잠금 SQL 적용 전)만 예전 직접 업데이트로 대체
    console.warn(`${tableName} 조회수 RPC 실패, 직접 업데이트 시도:`, rpcError.message);

    // Supabase에서 현재 조회수 가져오기
    const { data: currentPost, error: fetchError } = await window.supabaseClient
      .from(tableName)
      .select('views')
      .eq('id', postId)
      .single();

    if (fetchError) {
      console.error(`${tableName} 조회수 조회 실패:`, fetchError);
      return;
    }

    // 조회수 증가
    const legacyNewViews = (currentPost.views || 0) + 1;
    const { error: updateError } = await window.supabaseClient
      .from(tableName)
      .update({ views: legacyNewViews })
      .eq('id', postId);

    if (updateError) {
      console.error(`${tableName} 조회수 증가 실패:`, updateError);
      return;
    }

    console.log(`${tableName} ID ${postId} 조회수 증가: ${legacyNewViews}`);

  } catch (error) {
    console.error(`${tableName} 조회수 증가 중 오류:`, error);
  }
}

// =============================================================================
// II. 페이지별 콘텐츠 설정
// =============================================================================

const PAGE_HERO_CONFIGS = {
    'academy_introduction.html': { title: '인사말', description: '여러분을 환영합니다.', breadcrumb: '학원소개 > 인사말', badge: '학원소개' },
    'academy_history.html': { title: '학원연혁', description: '신동탄간호학원의 발자취', breadcrumb: '학원소개 > 학원연혁', badge: '학원소개' },
    'academy_instructors.html': { title: '강사진', description: '최고의 강사진을 소개합니다.', breadcrumb: '학원소개 > 강사진', badge: '학원소개' },
    'academy_facilities.html': { title: '시설안내', description: '최신 시설을 갖춘 교육 환경', breadcrumb: '학원소개 > 시설안내', badge: '학원소개' },
    'academy_location.html': { title: '오시는 길', description: '학원 위치를 안내해 드립니다.', breadcrumb: '학원소개 > 오시는 길', badge: '학원소개' },
    
    'education_course-nursing-assistant.html': { title: '간호조무사 교육과정', description: '국가공인 간호조무사 자격 취득 과정입니다.', breadcrumb: '교육안내 > 간호조무사 교육과정', badge: '교육안내' },
    'education_course-coordinator.html': { title: '병원코디네이터', description: '병원의 얼굴, 의료 서비스 전문가를 양성합니다.', breadcrumb: '교육안내 > 병원코디네이터', badge: '교육안내' },
    'education_course-psychological-counselor.html': { title: '심리상담사', description: '마음의 병을 치유하는 따뜻한 전문가 과정입니다.', breadcrumb: '교육안내 > 심리상담사', badge: '교육안내' },
    'education_course-hospital-companion.html': { title: '병원동행 매니저', description: '환자의 병원 동행을 전문적으로 관리하는 매니저 양성 과정입니다.', breadcrumb: '교육안내 > 병원동행 매니저', badge: '교육안내' },
    'education_course-insurance-evaluation.html': { title: '보험심사평가사 2급', description: '보험심사평가사 2급 자격증 취득 과정입니다.', breadcrumb: '교육안내 > 보험심사평가사 2급', badge: '교육안내' },
    'education_course-efr.html': { title: 'EFR', description: '심폐소생술 국제라이센스 과정', breadcrumb: '교육안내 > EFR', badge: '교육안내' },
    'education_course-exam-info.html': { title: '국가시험 안내', description: '간호조무사 국가시험 정보를 안내합니다.', breadcrumb: '교육안내 > 국가시험 안내', badge: '교육안내' },
    
    'recruitment_recruit-info.html': { title: '모집요강', description: '신동탄간호학원의 최신 모집 정보를 확인하세요.', breadcrumb: '입학안내 > 모집요강', badge: '입학안내' },
    'recruitment_funding-info.html': { title: '국비과정모집(국민내일배움카드제)', description: '국민내일배움카드 등 다양한 국비지원 프로그램을 안내합니다.', breadcrumb: '입학안내 > 국비과정모집(국민내일배움카드제)', badge: '입학안내' },
    
    'job_info.html': { title: '진학', description: '진학 정보를 안내합니다.', breadcrumb: '취업/진학 > 진학', badge: '취업/진학' },
    'job_employment.html': { title: '취업(협력기관)', description: '체계적인 취업 지원 프로그램을 통해 성공적인 취업을 돕습니다.', breadcrumb: '취업/진학 > 취업(협력기관)', badge: '취업/진학' },

    'community_notice.html': { title: '공지사항', description: '학원의 주요 소식과 공지사항을 확인하세요.', breadcrumb: '커뮤니티 > 공지사항', badge: '커뮤니티' },
    'community_notice_detail.html': { title: '공지사항 상세', description: '공지사항의 상세 내용을 확인하세요.', breadcrumb: '커뮤니티 > 공지사항 > 상세', badge: '커뮤니티' },
    'community_qa.html': { title: 'Q&A', description: '자주 묻는 질문에 대한 답변입니다.', breadcrumb: '커뮤니티 > Q&A', badge: '커뮤니티' },
    'community_gallery.html': { title: '갤러리', description: '신동탄간호학원의 다채로운 활동 모습을 사진으로 만나보세요.', breadcrumb: '커뮤니티 > 갤러리', badge: '커뮤니티' },
    'community_gallery_detail.html': { title: '갤러리 상세', description: '갤러리 이미지와 상세 내용을 확인하세요.', breadcrumb: '커뮤니티 > 갤러리 > 상세', badge: '커뮤니티' },
    'community_jobs.html': { title: '취업/구인', description: '채용 정보를 확인하고 취업 기회를 잡으세요.', breadcrumb: '커뮤니티 > 취업/구인', badge: '커뮤니티' },
    'community_jobs_detail.html': { title: '취업/구인 상세', description: '채용 정보의 상세 내용을 확인하세요.', breadcrumb: '커뮤니티 > 취업/구인 > 상세', badge: '커뮤니티' },
};

/**
 * 페이지 히어로 컴포넌트를 설정하고 동적으로 내용을 채웁니다.
 */
async function configurePageHero() {
  const pageHeroContainer = document.getElementById('page-hero-container');
  if (!pageHeroContainer) return;

  const currentPage = getCurrentPage();
  const config = PAGE_HERO_CONFIGS[currentPage];
  if (!config) return;

  await loadComponent('#page-hero-container', 'page-hero.html', () => {
    const titleEl = document.getElementById('page-title');
    const descriptionEl = document.getElementById('page-description');
    const breadcrumbEl = document.getElementById('breadcrumb-path');
    const badgeEl = document.querySelector('.badge-text');

    // 모든 뷰에 대한 기본값 설정
    if (titleEl) titleEl.textContent = config.title;
    if (descriptionEl) descriptionEl.textContent = config.description;
    if (breadcrumbEl) breadcrumbEl.textContent = config.breadcrumb;
    if (badgeEl) badgeEl.textContent = config.badge;
  });
}

// =============================================================================
// III. UI 기능 초기화
// =============================================================================

/**
 * 현재 페이지에 해당하는 메뉴 아이템을 활성화합니다.
 */
function activateCurrentMenu() {
  const currentPage = getCurrentPage();
  if (currentPage === 'index.html') return;

  document.querySelectorAll('.main-menu .menu-item').forEach(item => {
    const submenuLink = item.querySelector(`.submenu a[href="${currentPage}"]`);
    if (submenuLink) {
        item.classList.add('active');
        submenuLink.classList.add('active');
    }
  });
}

/**
 * 모바일 메뉴 토글 기능을 설정합니다.
 */
function setupMobileMenu() {
  const header = document.querySelector('.header');
  const toggleButton = document.querySelector('.mobile-menu-toggle');
  const mainMenu = document.querySelector('.main-menu');

  if (!header || !toggleButton || !mainMenu) {
    console.warn('모바일 메뉴 구성 요소(헤더, 토글 버튼, 메인 메뉴)를 찾을 수 없습니다.');
    return;
  }

  // 메뉴 항목 클릭 시 서브메뉴 토글 (모바일 전용)
  mainMenu.querySelectorAll('ul .menu-item > a').forEach(menuLink => {
    const menuItem = menuLink.parentElement;
    const submenu = menuItem.querySelector('.submenu-container');
    if (submenu) {
      menuLink.addEventListener('click', (event) => {
        // 모바일: 서브메뉴 펼치기/접기, PC: 링크된 첫 페이지로 이동
        if (window.innerWidth <= 768) {
          event.preventDefault();
          menuItem.classList.toggle('submenu-open');
        }
      });
    }
  });

  // 햄버거 메뉴 토글
  toggleButton.addEventListener('click', () => {
    mainMenu.classList.toggle('mobile-open');
    header.classList.toggle('mobile-active');
    
    const isExpanded = toggleButton.getAttribute('aria-expanded') === 'true';
    toggleButton.setAttribute('aria-expanded', !isExpanded);
    toggleButton.setAttribute('aria-label', isExpanded ? '메뉴 열기' : '메뉴 닫기');
  });

  // 메뉴 외부 클릭 시 닫기
  document.addEventListener('click', (event) => {
    if (!header.contains(event.target)) {
      mainMenu.classList.remove('mobile-open');
      header.classList.remove('mobile-active');
      toggleButton.setAttribute('aria-expanded', 'false');
      toggleButton.setAttribute('aria-label', '메뉴 열기');
    }
  });
}

/**
 * 데스크탑 메뉴 키보드 접근성을 설정합니다.
 */
function setupDesktopKeyboardNav() {
  document.querySelectorAll('.main-menu .menu-item').forEach(item => {
    const menuLink = item.querySelector('.menu-link[aria-haspopup]');
    if (!menuLink) return;
    const submenuContainer = item.querySelector('.submenu-container');
    if (!submenuContainer) return;
    const submenuLinks = Array.from(submenuContainer.querySelectorAll('a'));

    // aria-expanded: 포커스가 menu-item 내부에 있을 때 true
    item.addEventListener('focusin', () => {
      menuLink.setAttribute('aria-expanded', 'true');
    });
    item.addEventListener('focusout', (e) => {
      if (!item.contains(e.relatedTarget)) {
        menuLink.setAttribute('aria-expanded', 'false');
      }
    });

    // Enter/Space → 첫 번째 서브메뉴 항목으로 이동
    menuLink.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (submenuLinks[0]) submenuLinks[0].focus();
      }
    });

    // Escape → 서브메뉴 닫고 메뉴 링크로 복귀
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        menuLink.focus();
        menuLink.setAttribute('aria-expanded', 'false');
      }
    });

    // 서브메뉴 내 ArrowDown/ArrowUp 화살표 이동
    submenuLinks.forEach((link, i) => {
      link.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (submenuLinks[i + 1]) submenuLinks[i + 1].focus();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (submenuLinks[i - 1]) submenuLinks[i - 1].focus();
          else menuLink.focus();
        }
      });
    });
  });
}

/**
 * 스크롤에 따른 애니메이션 효과를 초기화합니다.
 */
function initScrollEffects() {
  const elements = document.querySelectorAll('.animate-on-scroll');
  
  if (elements.length === 0) return;
  
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('animated');
        observer.unobserve(entry.target);
      }
    });
  }, {
    threshold: 0.1,
    rootMargin: '0px 0px -50px 0px'
  });

  elements.forEach(element => observer.observe(element));

  // 페이지 로드 시 이미 화면에 보이는 요소는 즉시 표시
  elements.forEach(element => {
    const rect = element.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0) {
      element.classList.add('animated');
    }
  });
}

/**
 * 탭 UI 기능을 초기화합니다.
 */
function initTabs() {
  document.querySelectorAll('.tabs-container').forEach(container => {
    const buttons = container.querySelectorAll('.tab-button');
    buttons.forEach(button => {
      button.addEventListener('click', function() {
        const targetId = this.dataset.target;
        buttons.forEach(btn => btn.classList.remove('active'));
        this.classList.add('active');
        container.querySelectorAll('.tab-content').forEach(content => {
          content.classList.toggle('active', content.dataset.id === targetId);
        });
      });
    });
  });
}

/**
 * 아코디언 UI 기능을 초기화합니다.
 */
function initAccordion() {
  document.querySelectorAll('.accordion-container').forEach(container => {
    container.querySelectorAll('.accordion-item').forEach(item => {
      // 이미 다른 스크립트가 동작을 연결한 항목은 건너뜀 (중복 연결 시 클릭해도 열리지 않음)
      if (item.dataset.accordionBound) return;
      item.dataset.accordionBound = 'common';
      const header = item.querySelector('.accordion-header');
      header?.addEventListener('click', function() {
        const isActive = item.classList.contains('active');
        // Close all other items in the same accordion
        container.querySelectorAll('.accordion-item').forEach(otherItem => {
          if (otherItem !== item) {
            otherItem.classList.remove('active');
            otherItem.querySelector('.accordion-content').style.maxHeight = null;
          }
        });
        // Toggle current item
        item.classList.toggle('active', !isActive);
        const content = item.querySelector('.accordion-content');
        content.style.maxHeight = !isActive ? content.scrollHeight + 'px' : null;
      });
    });
  });
}

/**
 * 갤러리 필터 기능을 초기화합니다.
 */
function initGalleryFilter() {
    const filterContainer = document.querySelector('.gallery-filter');
    if (!filterContainer) return;

    const filterButtons = filterContainer.querySelectorAll('button');
    const galleryItems = document.querySelectorAll('.gallery-item');

    filterButtons.forEach(button => {
        button.addEventListener('click', () => {
            const filter = button.dataset.filter;
            filterButtons.forEach(btn => btn.classList.remove('active'));
            button.classList.add('active');
            galleryItems.forEach(item => {
                item.style.display = (filter === 'all' || item.dataset.category === filter) ? 'block' : 'none';
            });
        });
    });
}

/**
 * 페이지 최상단으로 부드럽게 스크롤합니다.
 */
function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/**
 * 시설 둘러보기 갤러리 초기화 - 사용되지 않으므로 삭제
 */
/*
async function initFacilitiesGallery() {
  const galleryContainer = document.querySelector('.gallery-container');
  if (!galleryContainer) return;

  try {
    const response = await fetch('db.json');
    if (!response.ok) {
      throw new Error('db.json을 불러오는데 실패했습니다.');
    }
    const db = await response.json();
    const images = db.facilities;

    if (!images || images.length === 0) return;

    // 갤러리 HTML 동적 생성
    const mainImageContainer = document.createElement('div');
    mainImageContainer.className = 'main-image-container';
    const mainImage = document.createElement('img');
    mainImage.id = 'main-gallery-image';
    mainImage.src = images[0].src;
    mainImage.alt = images[0].alt;
    mainImageContainer.appendChild(mainImage);

    const thumbnailContainer = document.createElement('div');
    thumbnailContainer.className = 'thumbnail-container';

    images.forEach((image, index) => {
      const thumbnail = document.createElement('img');
      thumbnail.src = image.src;
      thumbnail.alt = image.alt;
      thumbnail.className = 'thumbnail';
      if (index === 0) {
        thumbnail.classList.add('active');
      }

      thumbnail.addEventListener('click', function() {
        mainImage.src = this.src;
        document.querySelectorAll('.thumbnail-container .thumbnail').forEach(t => t.classList.remove('active'));
        this.classList.add('active');
      });
      thumbnailContainer.appendChild(thumbnail);
    });

    galleryContainer.innerHTML = ''; // 기존 내용 삭제
    galleryContainer.appendChild(mainImageContainer);
    galleryContainer.appendChild(thumbnailContainer);

  } catch (error) {
    console.error('갤러리 초기화 중 오류 발생:', error);
    galleryContainer.innerHTML = '<p>갤러리를 불러오는 데 문제가 발생했습니다.</p>';
  }
}
*/

// =============================================================================
// IV. 폼 및 모달 기능
// =============================================================================

/**
 * 폼 필드의 유효성을 검사합니다.
 * @param {HTMLFormElement} formElement - 검사할 폼 요소
 * @returns {boolean} 유효성 통과 여부
 */
function validateForm(formElement) {
  let isValid = true;
  formElement.querySelectorAll('[required]').forEach(input => {
    if (!input.value.trim()) {
      isValid = false;
      input.classList.add('error');
    } else {
      input.classList.remove('error');
    }
  });
  return isValid;
}

/**
 * 폼을 제출합니다. (유효성 검사 포함)
 * @param {HTMLFormElement} formElement - 제출할 폼 요소
 */
function submitForm(formElement) {
  if (validateForm(formElement)) {
    console.log('Form submitted successfully.');
    formElement.submit();
  } else {
    console.log('Form validation failed.');
  }
}

// =============================================================================
// V. DOM 로드 완료 후 실행
// =============================================================================

document.addEventListener('DOMContentLoaded', async function() {

  // 로더 안전망: JS 오류가 나도 5초 후 자동 제거
  const _loaderGuard = setTimeout(() => hidePageLoader(), 5000);

  // 1. 공통 컴포넌트 로드 — header/footer/page-hero 동시 병렬 fetch
  const heroContainer = document.getElementById('page-hero-container');
  await Promise.all([
    loadComponent('header.header', 'header.html', () => {
      activateCurrentMenu();
      setupMobileMenu();
      setupDesktopKeyboardNav();
    }),
    loadComponent('footer.footer', 'footer.html'),
    heroContainer ? configurePageHero() : Promise.resolve()
  ]);

  clearTimeout(_loaderGuard);
  hidePageLoader();

  // 스크롤하면 상단 메뉴를 조금 낮추고 옅은 그림자 표시 (style.css .is-scrolled)
  const headerEl = document.querySelector('header.header');
  if (headerEl) {
    let scrolled = null;
    const onScroll = () => {
      const now = window.scrollY > 8;
      if (now !== scrolled) { scrolled = now; headerEl.classList.toggle('is-scrolled', now); }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // 관리자가 바꾼 로고·파비콘 반영 (캐시값은 이미 적용됨, 여기서 최신값 확인)
  if (window.SiteBranding) { SiteBranding.apply(document); SiteBranding.refresh(); }

  // 3. 공통 UI 컴포넌트 초기화
  initScrollEffects();
  initTabs();
  initAccordion();
  initGalleryFilter();
  initMobileFloatingContact();
  initPageEndContact();
  initSubMenuTabs();
  // initFacilitiesGallery(); // 이 함수는 initFacilitiesPage로 대체되었으므로 삭제합니다.

  // 4. 페이지별 고유 스크립트 실행 (필요한 경우)
  const currentPage = getCurrentPage();
  switch (currentPage) {
    case 'index.html':
    case '':
      initLatestNews();
      initHomeGallery();
      break;
    case 'academy_instructors.html':
      initInstructorsPage();
      break;
    case 'academy_location.html':
      initLocationMap();
      break;
    case 'community_gallery.html':
      initGalleryPage();
      break;
    case 'community_gallery_detail.html':
      initGalleryDetailPage();
      break;
    case 'community_jobs.html':
      initJobsPage();
      break;
    case 'community_jobs_detail.html':
      initJobsDetailPage();
      break;
    // community_jobs_write.html 파일이 존재하지 않으므로 케이스 제거됨
    case 'job_employment.html':
      initEmploymentPage();
      break;
    // academy_facilities.html: 슬라이더는 페이지 안의 스크립트가 담당합니다.
    case 'community_notice.html':
      initNoticePage();
      break;
    case 'community_notice_detail.html':
      initNoticeDetailPage();
      break;
    default:
      // 기본적으로 실행될 스크립트 없음
      break;
  }

  // 6. 페이지 이동 링크 클릭 시 즉시 로더 표시
  document.addEventListener('click', function(e) {
    const link = e.target.closest('a');
    if (!link) return;
    const href = link.getAttribute('href');
    if (!href ||
        href.startsWith('#') ||
        href.startsWith('mailto:') ||
        href.startsWith('tel:') ||
        href.startsWith('javascript:') ||
        link.target === '_blank' ||
        e.ctrlKey || e.metaKey || e.shiftKey) return;

    // 모바일에서 서브메뉴가 있는 최상위 메뉴는 펼치기만 하므로 로더 표시 안 함
    if (window.innerWidth <= 768 &&
        link.classList.contains('menu-link') &&
        link.closest('.menu-item') &&
        link.closest('.menu-item').querySelector('.submenu-container')) return;

    showPageLoader();
  }, true);

  // bfcache(뒤로가기 캐시)로 복원될 때 로더 제거
  window.addEventListener('pageshow', function(e) {
    if (e.persisted) hidePageLoader();
  });

  console.log("신동탄간호학원 스크립트 초기화 완료.");
});

/**
 * 모바일 하단 고정 문의 버튼 (768px 이하에서만 표시)
 */
/**
 * 하위 페이지 제목 아래에 같은 메뉴 안의 페이지 탭 줄을 붙입니다.
 * 탭 목록은 상단 메뉴(header.html)의 하위 메뉴를 그대로 읽어 씁니다.
 */
function initSubMenuTabs() {
  const hero = document.getElementById('page-hero-container');
  if (!hero || document.querySelector('.sub-tabs')) return;
  const detailToList = {
    'community_jobs_detail.html': 'community_jobs.html',
    'community_notice_detail.html': 'community_notice.html',
    'community_gallery_detail.html': 'community_gallery.html'
  };
  const page = getCurrentPage();
  const target = detailToList[page] || page;
  const submenus = document.querySelectorAll('header.header .submenu');
  const submenu = [...submenus].find(ul => ul.querySelector(`a[href="${target}"]`));
  if (!submenu) return;
  const links = [...submenu.querySelectorAll('a[href]')];
  if (links.length < 2) return;

  const nav = document.createElement('nav');
  nav.className = 'sub-tabs';
  nav.setAttribute('aria-label', '같은 메뉴의 다른 페이지');
  nav.innerHTML = '<ul>' + links.map(a => {
    const href = a.getAttribute('href');
    const current = href === target ? ' aria-current="page"' : '';
    return `<li><a href="${href}"${current}>${escapeHtml(a.textContent.trim())}</a></li>`;
  }).join('') + '</ul>';
  hero.insertAdjacentElement('afterend', nav);

  // 휴대폰에서 탭이 넘치면 현재 탭이 보이도록 가로 스크롤
  const active = nav.querySelector('[aria-current="page"]');
  if (active) {
    const ul = nav.querySelector('ul');
    ul.scrollLeft = Math.max(0, active.offsetLeft - (ul.clientWidth - active.offsetWidth) / 2);
  }
}

/**
 * 모집요강·국비과정·교육과정 페이지 끝에 상담 버튼을 붙입니다 (PC 화면).
 * 휴대폰은 화면 아래 고정 상담 바가 이미 있어 표시하지 않습니다.
 */
function initPageEndContact() {
  const page = getCurrentPage();
  const targets = ['recruitment_recruit-info.html', 'recruitment_funding-info.html'];
  if (!targets.includes(page) && !page.startsWith('education_course-')) return;
  if (document.getElementById('page-end-contact')) return;

  const main = document.getElementById('main-content') || document.querySelector('main');
  if (!main) return;
  const sections = main.querySelectorAll(':scope > section');
  const lastSection = sections[sections.length - 1];
  const host = (lastSection && lastSection.querySelector(':scope > .container')) || main;

  const style = document.createElement('style');
  style.textContent = `
    #page-end-contact {
      margin: 3rem auto 3.5rem;
      max-width: 720px;
      padding: 1.75rem 1.5rem;
      background: #fff;
      border: 1px solid #e2e8f0;
      border-top: 4px solid var(--primary, #1a365d);
      border-radius: 12px;
      text-align: center;
      box-shadow: 0 4px 16px rgba(26, 54, 93, 0.06);
    }
    #page-end-contact h2 {
      margin: 0 0 1.1rem;
      font-size: 1.25rem;
      font-weight: 700;
      color: var(--primary, #1a365d);
    }
    #page-end-contact .pec-buttons {
      display: flex;
      justify-content: center;
      gap: 0.75rem;
      flex-wrap: wrap;
    }
    #page-end-contact a {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      min-width: 210px;
      justify-content: center;
      padding: 0.85rem 1.4rem;
      border-radius: 8px;
      font-size: 1.05rem;
      font-weight: 700;
      text-decoration: none;
      transition: transform 0.15s, box-shadow 0.15s;
    }
    #page-end-contact a:hover,
    #page-end-contact a:focus-visible {
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
    }
    #page-end-contact .pec-call { background: var(--primary, #1a365d); color: #fff; }
    #page-end-contact .pec-kakao { background: #f9e000; color: #3c1e1e; }
    @media (max-width: 768px) {
      #page-end-contact { display: none; }
    }
  `;
  document.head.appendChild(style);

  const box = document.createElement('aside');
  box.id = 'page-end-contact';
  box.setAttribute('aria-labelledby', 'page-end-contact-title');
  box.innerHTML = `
    <h2 id="page-end-contact-title">수강 상담</h2>
    <div class="pec-buttons">
      <a href="tel:031-8003-2456" class="pec-call"><i class="fas fa-phone" aria-hidden="true"></i> 전화 상담 031-8003-2456</a>
      <a href="https://pf.kakao.com/_ExlqgC" target="_blank" rel="noopener noreferrer" class="pec-kakao"><i class="fas fa-comment" aria-hidden="true"></i> 카카오톡 상담</a>
    </div>
  `;
  host.appendChild(box);
}

function initMobileFloatingContact() {
  if (document.getElementById('mobile-float-contact')) return;

  const style = document.createElement('style');
  style.textContent = `
    #mobile-float-contact {
      display: none;
      position: fixed;
      bottom: 0;
      left: 0;
      right: 0;
      z-index: 9990;
      display: flex;
    }
    #mobile-float-contact a {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.4rem;
      padding: 0.9rem 0;
      font-size: 1rem;
      font-weight: 700;
      text-decoration: none;
      color: white;
    }
    #mobile-float-contact .float-call { background: #334a6c; }
    #mobile-float-contact .float-kakao { background: #f9e000; color: #3c1e1e; }
    @media (min-width: 769px) {
      #mobile-float-contact { display: none !important; }
    }
  `;
  document.head.appendChild(style);

  const bar = document.createElement('div');
  bar.id = 'mobile-float-contact';
  bar.innerHTML = `
    <a href="tel:031-8003-2456" class="float-call"><i class="fas fa-phone"></i> 전화 상담</a>
    <a href="https://pf.kakao.com/_ExlqgC" target="_blank" rel="noopener noreferrer" class="float-kakao"><i class="fas fa-comment"></i> 카카오톡 상담</a>
  `;
  document.body.appendChild(bar);

  // 플로팅 바 높이만큼 footer에 여백 추가
  const footer = document.querySelector('footer.footer');
  if (footer) {
    const applyFooterPadding = () => {
      if (window.innerWidth <= 768) {
        footer.style.paddingBottom = `calc(${bar.offsetHeight || 56}px + 2rem + env(safe-area-inset-bottom, 0px))`;
      } else {
        footer.style.paddingBottom = '';
      }
    };
    applyFooterPadding();
    window.addEventListener('resize', applyFooterPadding);
  }
}

/**
 * 강사진 페이지 초기화
 */
async function initInstructorsPage() {
  const instructorsSection = document.getElementById('instructors-section');
  if (!instructorsSection) return;

  const listView = document.getElementById('instructor-list-view');
  const detailView = document.getElementById('instructor-detail-view');
  const grid = document.getElementById('instructor-grid');

  try {
    // Supabase에서 강사 정보 가져오기
    if (window.db && window.db.instructors) {
      const instructors = await window.db.instructors.getAll();
      console.log('Supabase에서 강사 정보 로드 완료:', instructors.length, '명');
      
      if (!instructors || instructors.length === 0) {
        grid.innerHTML = `
          <div class="empty-state" style="grid-column:1/-1">
            <i class="fas fa-users"></i>
            <p>등록된 강사 정보가 없습니다.</p>
          </div>`;
        return;
      }

      // 강사 목록 렌더링
      grid.innerHTML = instructors.map(instructor => `
        <div class="instructor-card" data-id="${instructor.id}">
          <div class="img-container">
            <img src="${escapeHtml(instructor.image)}" alt="${escapeHtml(instructor.name)} ${escapeHtml(instructor.title)}">
          </div>
          <div class="name">${escapeHtml(instructor.name)}</div>
          <div class="title">${escapeHtml(instructor.title)}</div>
          <button class="details-btn">자세히 보기</button>
        </div>
      `).join('');

      // 카드 전체 클릭 이벤트
      grid.addEventListener('click', (e) => {
        const card = e.target.closest('.instructor-card');
        if (card) {
          const instructor = instructors.find(i => String(i.id) === card.dataset.id);
          if (instructor) showDetailView(instructor);
        }
      });

      // 상세 뷰 렌더링 및 표시
      const showDetailView = (instructor) => {
        detailView.innerHTML = `
          <div class="instructor-detail-container">
            <div class="back-to-list">
              <i class="fas fa-arrow-left"></i>
              <span>목록으로 돌아가기</span>
            </div>
            <div class="detail-content">
              <div class="detail-img-container">
                <img src="${escapeHtml(instructor.image)}" alt="${escapeHtml(instructor.name)} ${escapeHtml(instructor.title)}">
              </div>
              <div class="detail-info">
                <div class="name">${escapeHtml(instructor.name)}</div>
                <div class="title">${escapeHtml(instructor.title)}</div>
                <ul class="details-list">
                  ${(Array.isArray(instructor.details) ? instructor.details : (instructor.details ? [instructor.details] : [])).map(detail => `<li>${escapeHtml(detail)}</li>`).join('')}
                </ul>
              </div>
            </div>
          </div>
        `;
        
        listView.style.display = 'none';
        detailView.style.display = 'block';

        // 스크롤을 최상단으로 이동
        window.scrollTo({ top: 0, behavior: 'smooth' });

        // '목록으로 돌아가기' 버튼 이벤트 리스너
        detailView.querySelector('.back-to-list').addEventListener('click', () => {
          detailView.style.display = 'none';
          listView.style.display = 'block';
          detailView.innerHTML = '';
        });
      };

    } else {
      // Supabase가 없는 경우 에러 메시지 표시
      console.error('Supabase 데이터베이스에 연결할 수 없습니다.');
      grid.innerHTML = '<p>강사 정보를 불러올 수 없습니다. 잠시 후 다시 시도해주세요.</p>';
    }

  } catch (error) {
    console.error('강사 정보 페이지 초기화 오류:', error);
    grid.innerHTML = '<p>강사 정보를 불러오는 데 실패했습니다.</p>';
  }
}

/**
 * 오시는 길 페이지 지도 초기화
 */
function initLocationMap() {
  const mapContainer = document.getElementById('map');
  if (!mapContainer) return;

  // 학원 위치 좌표 (경기도 화성시 메타폴리스로 38, 반송동 103-2)
  const academyLatLng = [37.2019, 127.0705];

  // 지도 생성
  const map = L.map('map').setView(academyLatLng, 16);

  // 지도 타일 레이어 추가 (OpenStreetMap)
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);

  // 마커 추가
  const marker = L.marker(academyLatLng).addTo(map);

  // 마커에 팝업 추가
  marker.bindPopup(
    `<b>신동탄간호학원</b><br>경기도 화성시 메타폴리스로 38 (반송동)<br>천년프라자 401호`
  ).openPopup();
}

/**
 * 갤러리 페이지 초기화 (Supabase 연동)
 */
async function initGalleryPage() {
  const listContainer = document.getElementById('gallery-list');
  if (!listContainer) {
    console.error('gallery-list 요소를 찾을 수 없습니다.');
    return;
  }
  try {
    // Supabase에서 갤러리 데이터 불러오기
    const allItems = await db.gallery.getAll();
    let currentPage = 1;
    let itemsPerPage = 12; // 고정값으로 변경
    let sortOrder = 'created_at_desc';
    let filteredItems = [...allItems];
    const searchInput = document.getElementById('gallery-search-input');
    const searchBtn = document.getElementById('gallery-search-btn');
    const paginationContainer = document.getElementById('pagination');
    const totalPostsCounter = document.getElementById('total-posts-counter');
    const searchTypeSelect = document.getElementById('gallery-search-type');
    const sortOrderSelect = document.getElementById('sort-order');

    function sortItems(items, order) {
      let sorted = [...items];
      switch (order) {
        case 'created_at_desc':
          sorted.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
          break;
        case 'created_at_asc':
          sorted.sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
          break;
        case 'views_desc':
          sorted.sort((a, b) => (b.views || 0) - (a.views || 0));
          break;
        case 'title_asc':
          sorted.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
          break;
        default:
          break;
      }
      return sorted;
    }

    function performSearchAndRender() {
      const searchTerm = searchInput.value.toLowerCase().trim();
      const searchType = searchTypeSelect.value;
      filteredItems = allItems.filter(item => {
        if (!searchTerm) return true;
        const title = (item.title || '').toLowerCase();
        const content = (item.description || '').toLowerCase();
        switch (searchType) {
          case 'title':
            return title.includes(searchTerm);
          case 'content':
            return content.includes(searchTerm);
          case 'title_content':
            return title.includes(searchTerm) || content.includes(searchTerm);
          default:
            return true;
        }
      });
      filteredItems = sortItems(filteredItems, sortOrder);
      currentPage = 1;
      renderList(filteredItems, currentPage);
      setupPagination(filteredItems, currentPage);
    }

    searchBtn.addEventListener('click', performSearchAndRender);
    searchInput.addEventListener('keyup', (e) => { if (e.key === 'Enter') performSearchAndRender(); });
    sortOrderSelect.addEventListener('change', function() {
      sortOrder = this.value;
      filteredItems = sortItems(filteredItems, sortOrder);
      renderList(filteredItems, 1);
      setupPagination(filteredItems, 1);
    });

    // 렌더링 함수
    function renderList(items, page) {
      const startIdx = (page - 1) * itemsPerPage;
      const endIdx = startIdx + itemsPerPage;
      const pageItems = items.slice(startIdx, endIdx);
      if (items.length === 0) {
        listContainer.innerHTML = `<div style="text-align:center; padding: 3rem 1rem; color: #888;">
          <i class="fas fa-search" style="font-size:2rem; margin-bottom:1rem; display:block; opacity:0.4;"></i>
          <p style="font-size:1rem; margin-bottom:0.8rem;">검색 결과가 없습니다.</p>
          <button onclick="location.reload()" style="padding:0.5rem 1.2rem; border:1px solid #ccc; background:#fff; border-radius:6px; cursor:pointer; font-size:0.9rem;">초기화</button>
        </div>`;
        totalPostsCounter.textContent = `총 0건`;
        return;
      }
      listContainer.innerHTML = pageItems.map(item => {
        // parseGalleryImages 함수를 사용하여 안전하게 첫 번째 이미지만 가져오기
        const images = parseGalleryImages(item.image);
        const original = images[0] || '';
        const thumbnail = galleryThumbUrl(original);
        // description에서 HTML 태그 제거하여 텍스트만 추출
        const descriptionText = escapeHtml(htmlToText(item.description));
        // 상세페이지 URL
        const detailUrl = `community_gallery_detail.html?id=${item.id}`;
        return `
          <div class="board-row">
            <!-- 썸네일도 상세화면 링크로 이동 -->
            <a href="${detailUrl}">
              <img class="thumbnail" src="${escapeHtml(thumbnail)}" data-original="${escapeHtml(original)}" decoding="async" alt="${escapeHtml(item.title || '갤러리 이미지')}" loading="lazy">
            </a>
            <div class="title-section">
              <a href="${detailUrl}" class="title">${escapeHtml(item.title || '')}${newBadgeHtml(item)}</a>
              <div class="description">${descriptionText}</div>
              <div class="meta-info">
                <span class="date">${formatKoreaDate(item.created_at)}</span>
                <span class="views" style="margin-left:8px;"><i class="fas fa-eye"></i> ${item.views || 0}</span>
              </div>
            </div>
          </div>
        `;
      }).join('');
      totalPostsCounter.textContent = `총 ${items.length}건`;
      listContainer.querySelectorAll('img.thumbnail[data-original]').forEach(img => {
        attachThumbFallback(img, img.dataset.original);
        if (img.complete && img.naturalWidth === 0 && img.dataset.original && img.src !== img.dataset.original) {
          img.src = img.dataset.original;   // 이벤트 연결 전에 이미 실패한 경우
        }
      });
    }
    function setupPagination(items, page) {
      const totalPages = Math.ceil(items.length / itemsPerPage);
      const pagination = [];
      for (let i = 1; i <= totalPages; i++) {
        pagination.push(`<button class="${i === page ? 'active' : ''}" data-page="${i}">${i}</button>`);
      }
      paginationContainer.innerHTML = pagination.join('');
      paginationContainer.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', function() {
          const p = parseInt(this.dataset.page);
          renderList(items, p);
          setupPagination(items, p);
          const listEl = document.querySelector('#gallery-list');
          if (listEl) listEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });
    }
    // 초기 렌더링
    filteredItems = sortItems(filteredItems, sortOrder);
    renderList(filteredItems, currentPage);
    setupPagination(filteredItems, currentPage);
  } catch (error) {
    console.error('갤러리 페이지 초기화 오류:', error);
    listContainer.innerHTML += '<p style="text-align: center; padding: 2rem;">게시물을 불러오는 데 실패했습니다.</p>';
  }
}

/**
 * 갤러리 상세 페이지 초기화 (Supabase 연동)
 */
async function initGalleryDetailPage() {
  try {
    const urlParams = new URLSearchParams(window.location.search);
    const postId = parseInt(urlParams.get('id'));
    if (!postId) throw new Error('잘못된 접근입니다.');

    // Supabase에서 전체 gallery 데이터 가져오기
    const allItems = await db.gallery.getAll();
    // 현재 게시물 찾기
    const currentItem = allItems.find(item => item.id === postId);
    if (!currentItem) throw new Error('게시글을 찾을 수 없습니다.');

    // 조회수 증가 (화면 표시를 기다리게 하지 않음)
    incrementViewCount('gallery', postId);

    // 최신순 정렬로 이전/다음글 계산
    const sortedItems = allItems.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
    const currentIndex = sortedItems.findIndex(item => item.id === postId);
    // 최신순 목록 기준: 이전글 = 더 오래된 글, 다음글 = 더 최근 글
    const prevPost = currentIndex < sortedItems.length - 1 ? sortedItems[currentIndex + 1] : null;
    const nextPost = currentIndex > 0 ? sortedItems[currentIndex - 1] : null;

    // 여러 이미지 모두 렌더링
    const images = parseGalleryImages(currentItem.image);
    const imagesHtml = images.map((img, idx) => `<img src="${escapeHtml(galleryMediumUrl(img))}" data-original="${escapeHtml(img)}" alt="${escapeHtml(currentItem.title)}" style="max-width:100%;margin-bottom:1rem;" decoding="async"${idx > 0 ? ' loading="lazy"' : ''}>`).join('');
    const imageGroupEl = document.getElementById('gallery-detail-image-group');
    if (imageGroupEl) {
      imageGroupEl.innerHTML = imagesHtml;
      imageGroupEl.querySelectorAll('img[data-original]').forEach(el => {
        attachThumbFallback(el, el.dataset.original);
        if (el.complete && el.naturalWidth === 0 && el.src !== el.dataset.original) el.src = el.dataset.original;
      });
      initGalleryLightbox(imageGroupEl);
    } else {
      // fallback: 기존 단일 이미지 영역이 있다면 대체
      const imageEl = document.getElementById('gallery-detail-image');
      if (imageEl) {
        imageEl.outerHTML = `<div id="gallery-detail-image-group">${imagesHtml}</div>`;
      }
    }

    // 페이지 내용 업데이트
    document.getElementById('gallery-detail-title').textContent = currentItem.title;
    document.getElementById('gallery-detail-author').textContent = currentItem.author || '';
    document.getElementById('gallery-detail-date').textContent = formatKoreaDate(currentItem.created_at);
    document.getElementById('gallery-detail-views').textContent = currentItem.views || 0;
    // Quill 에디터 내용을 ql-editor 클래스로 감싸서 표시
    document.getElementById('gallery-detail-text').innerHTML = `<div class="ql-editor">${sanitizeRichText(currentItem.description || '')}</div>`;

    // 이전/다음글 네비게이션 업데이트
    const prevButton = document.getElementById('prev-button');
    const nextButton = document.getElementById('next-button');
    
    if (prevButton) {
      if (prevPost) {
        prevButton.href = `community_gallery_detail.html?id=${prevPost.id}`;
      } else {
        prevButton.classList.add('disabled');
        prevButton.href = '#';
        prevButton.onclick = (e) => e.preventDefault();
      }
    }

    if (nextButton) {
      if (nextPost) {
        nextButton.href = `community_gallery_detail.html?id=${nextPost.id}`;
      } else {
        nextButton.classList.add('disabled');
        nextButton.href = '#';
        nextButton.onclick = (e) => e.preventDefault();
      }
    }
    
  } catch (error) {
    console.error('갤러리 상세 페이지 초기화 오류:', error);
    // 에러 메시지를 갤러리 내용 영역에 표시
    const textElement = document.getElementById('gallery-detail-text');
    if (textElement) {
      textElement.innerHTML = '<p style="text-align: center; padding: 4rem; color: #666;">게시물을 불러오는 데 실패했습니다.</p>';
    }
  }
}

// =============================================================================
// Helper functions for localStorage
// =============================================================================
function getLocalJobs() {
    return JSON.parse(localStorage.getItem('shindongtan_jobs')) || [];
}

function saveLocalJobs(jobs) {
    localStorage.setItem('shindongtan_jobs', JSON.stringify(jobs));
}

function getJobViews() {
    return JSON.parse(localStorage.getItem('shindongtan_job_views')) || {};
}

function saveJobViews(views) {
    localStorage.setItem('shindongtan_job_views', JSON.stringify(views));
}

function incrementJobView(postId) {
    const viewedInSession = sessionStorage.getItem(`job_viewed_${postId}`);
    if (viewedInSession) return;

    const views = getJobViews();
    views[postId] = (views[postId] || 0) + 1;
    saveJobViews(views);

    sessionStorage.setItem(`job_viewed_${postId}`, 'true');
}

/**
 * 작성한 지 30일 이내 글이면 NEW 표시를 붙입니다 (공지사항·갤러리·구인 목록).
 * DB 시간 중 시간대 표기가 없는 값은 UTC로 봅니다.
 */
const NEW_POST_DAYS = 30;
function isNewPost(item) {
  // 목록에 보이는 날짜와 같은 기준 (date가 있으면 date, 없으면 created_at)
  let s = item && (item.date || item.created_at);
  if (!s) return false;
  s = String(s);
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) s = s.replace(' ', 'T') + 'Z';
  const t = new Date(s).getTime();
  if (isNaN(t)) return false;
  const age = Date.now() - t;
  return age >= 0 && age < NEW_POST_DAYS * 24 * 60 * 60 * 1000;
}
function newBadgeHtml(item) {
  return isNewPost(item) ? '<span class="new-badge" aria-label="새 글">NEW</span>' : '';
}

/**
 * 구인 글 상태: 'open'(진행중) | 'closed'(완료) | null(중요 공지글은 표시 안 함)
 * 관리자가 완료로 바꿨거나, 구인 마감일(close_date)이 한국 날짜 기준으로 지났으면 완료입니다.
 * (DB도 매일 0시 5분에 마감일이 지난 글을 완료로 바꾸지만, 화면은 그 전에도 바로 완료로 보여줍니다.)
 */
function todayKoreaDate() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
}
function getJobStatus(item) {
  if (!item || item.isnotice || item.isNotice) return null;
  if (item.status === 'closed') return 'closed';
  if (item.close_date && item.close_date < todayKoreaDate()) return 'closed';
  return 'open';
}
function jobStatusBadgeHtml(item) {
  const st = getJobStatus(item);
  if (!st) return '';
  return st === 'open'
    ? '<span class="job-status job-status-open">진행중</span>'
    : '<span class="job-status job-status-closed">완료</span>';
}

/**
 * 게시판 목록을 불러오는 동안 표 안에 안내 문구를 보여줍니다.
 * 목록을 그리면 renderList가 내용을 비우므로 자동으로 사라집니다.
 */
function showBoardLoading(listContainer) {
  const el = document.createElement('div');
  el.className = 'board-loading';
  el.setAttribute('role', 'status');
  el.style.cssText = 'text-align:center; padding:3rem 1rem; color:#666; font-size:0.95rem;';
  el.innerHTML = '<i class="fas fa-spinner fa-spin" style="margin-right:0.5rem;"></i>게시글을 불러오는 중입니다...';
  listContainer.appendChild(el);
}

/**
 * 목록은 본문 없이 받아오므로, 내용 검색을 처음 할 때만 본문을 한 번 받아 붙입니다.
 */
async function ensureBoardBodies(items, table, field) {
  if (items.__bodiesLoaded) return;
  const { data, error } = await window.supabaseClient.from(table).select('id,' + field);
  if (error) throw error;
  const byId = new Map(data.map(r => [r.id, r[field]]));
  items.forEach(item => { item[field] = byId.get(item.id) || ''; });
  items.__bodiesLoaded = true;
}

/**
 * 취업/구인정보 페이지 초기화 (Supabase 연동)
 */
async function initJobsPage() {
  const listContainer = document.getElementById('jobs-list');
  if (!listContainer) return;
  showBoardLoading(listContainer);

  try {
    // 목록용 데이터만 가볍게 불러오기 (본문은 내용 검색 때만)
    const allItems = await db.jobs.getList();
    let currentPage = 1;
    let itemsPerPage = 10;
    let sortOrder = 'created_at_desc';
    let filteredItems = [...allItems];
    const searchInput = document.getElementById('jobs-search-input');
    const searchBtn = document.getElementById('jobs-search-btn');
    const paginationContainer = document.getElementById('pagination');
    const totalPostsCounter = document.getElementById('total-posts-counter');
    const searchTypeSelect = document.getElementById('jobs-search-type');
    const itemsPerPageSelect = document.getElementById('items-per-page-select');

    function sortItems(items, order) {
      let sorted = [...items];
      switch (order) {
        case 'created_at_desc':
          sorted.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
          break;
        case 'created_at_asc':
          sorted.sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
          break;
        case 'views_desc':
          sorted.sort((a, b) => (b.views || 0) - (a.views || 0));
          break;
        case 'title_asc':
          sorted.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
          break;
        default:
          break;
      }
      return sorted;
    }

    async function performSearchAndRender() {
      const searchTerm = searchInput.value.toLowerCase().trim();
      const searchType = searchTypeSelect.value;
      if (searchTerm && searchType !== 'title') {
        try { await ensureBoardBodies(allItems, 'jobs', 'description'); }
        catch (e) { console.error('본문 검색용 데이터 로드 오류:', e); }
      }
      filteredItems = allItems.filter(item => {
        if (!searchTerm) return true;
        const title = (item.title || '').toLowerCase();
        const content = (item.description || item.content || '').toLowerCase();
        switch (searchType) {
          case 'title':
            return title.includes(searchTerm);
          case 'content':
            return content.includes(searchTerm);
          case 'title_content':
            return title.includes(searchTerm) || content.includes(searchTerm);
          default:
            return true;
        }
      });
      filteredItems = sortItems(filteredItems, sortOrder);
      currentPage = 1;
      renderList(filteredItems, currentPage);
      setupPagination(filteredItems, currentPage);
    }

    // 렌더링 함수
    function renderList(items, page) {
      // 중요공지 먼저, 그 안에서 최신순, 일반공지도 최신순
      items = [...items].sort((a, b) => {
        if ((b.isnotice || b.isNotice ? 1 : 0) !== (a.isnotice || a.isNotice ? 1 : 0)) {
          return (b.isnotice || b.isNotice ? 1 : 0) - (a.isnotice || a.isNotice ? 1 : 0);
        }
        return (b.date || b.created_at || '').localeCompare(a.date || a.created_at || '');
      });
      const header = listContainer.querySelector('.board-header');
      listContainer.innerHTML = '';
      listContainer.appendChild(header);
      if (items.length === 0) {
        const emptyEl = document.createElement('div');
        emptyEl.innerHTML = `<div style="text-align:center; padding: 3rem 1rem; color: #888;">
          <i class="fas fa-search" style="font-size:2rem; margin-bottom:1rem; display:block; opacity:0.4;"></i>
          <p style="font-size:1rem; margin-bottom:0.8rem;">검색 결과가 없습니다.</p>
          <button onclick="location.reload()" style="padding:0.5rem 1.2rem; border:1px solid #ccc; background:#fff; border-radius:6px; cursor:pointer; font-size:0.9rem;">초기화</button>
        </div>`;
        listContainer.appendChild(emptyEl);
        totalPostsCounter.textContent = `전체 0개`;
        return;
      }
      const start = (page - 1) * itemsPerPage;
      const end = start + itemsPerPage;
      const paginatedItems = items.slice(start, end);
      paginatedItems.forEach((item, index) => {
        const itemNumber = items.length - start - index;
        const row = createRowJobs(item, itemNumber);
        listContainer.appendChild(row);
      });
      totalPostsCounter.textContent = `전체 ${items.length}개`;
    }
    
    function createRowJobs(item, itemNumber) {
      const isNotice = item.isnotice || item.isNotice;
      const row = document.createElement('div');
      row.className = `board-row${isNotice ? ' notice' : ''}`;
      const isMobile = window.innerWidth <= 768;
      row.innerHTML = `
        <div class="number">${isNotice ? '중요' : itemNumber}</div>
        <div class="title">
          ${jobStatusBadgeHtml(item)}<a href="community_jobs_detail.html?id=${item.id}">${escapeHtml(item.title)}</a>${newBadgeHtml(item)}
          ${isMobile ? `<span class="mobile-date">${formatKoreaDate(item.date || item.created_at)}</span>` : ''}
        </div>
        <div class="author">${escapeHtml(item.author || '관리자')}</div>
        <div class="date">${formatKoreaDate(item.date || item.created_at)}</div>
        <div class="views">${item.views || 0}</div>
      `;
      return row;
    }
    
    function setupPagination(items, page) {
      paginationContainer.innerHTML = '';
      const pageCount = Math.ceil(items.length / itemsPerPage);
      if (pageCount <= 1) return;

      // 이전 페이지 버튼
      if (page > 1) {
        const prevBtn = document.createElement('button');
        prevBtn.innerHTML = '<i class="fas fa-chevron-left"></i>';
        prevBtn.addEventListener('click', () => {
          currentPage = page - 1;
          renderList(items, currentPage);
          setupPagination(items, currentPage);
          const listEl = document.querySelector('#jobs-list');
          if (listEl) listEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        paginationContainer.appendChild(prevBtn);
      }

      // 페이지 번호 버튼들
      const startPage = Math.max(1, page - 2);
      const endPage = Math.min(pageCount, page + 2);

      for (let i = startPage; i <= endPage; i++) {
        const pageBtn = document.createElement('button');
        pageBtn.innerText = i;
        if (i === page) pageBtn.classList.add('active');
        pageBtn.addEventListener('click', () => {
          currentPage = i;
          renderList(items, currentPage);
          setupPagination(items, currentPage);
          const listEl = document.querySelector('#jobs-list');
          if (listEl) listEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        paginationContainer.appendChild(pageBtn);
      }

      // 다음 페이지 버튼
      if (page < pageCount) {
        const nextBtn = document.createElement('button');
        nextBtn.innerHTML = '<i class="fas fa-chevron-right"></i>';
        nextBtn.addEventListener('click', () => {
          currentPage = page + 1;
          renderList(items, currentPage);
          setupPagination(items, currentPage);
          const listEl = document.querySelector('#jobs-list');
          if (listEl) listEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        paginationContainer.appendChild(nextBtn);
      }
    }

    // 게시글 개수 변경 이벤트
    itemsPerPageSelect.addEventListener('change', function() {
      itemsPerPage = parseInt(this.value);
      currentPage = 1;
      renderList(filteredItems, currentPage);
      setupPagination(filteredItems, currentPage);
    });

    searchBtn.addEventListener('click', performSearchAndRender);
    searchInput.addEventListener('keyup', (e) => { if (e.key === 'Enter') performSearchAndRender(); });

    // 초기 렌더링
    filteredItems = sortItems(filteredItems, sortOrder);
    renderList(filteredItems, currentPage);
    setupPagination(filteredItems, currentPage);
  } catch (error) {
    console.error('취업/구인정보 페이지 초기화 오류:', error);
    listContainer.innerHTML += '<p style="text-align: center; padding: 2rem;">게시물을 불러오는 데 실패했습니다.</p>';
  }
}

/**
 * 취업/구인정보 상세 페이지 초기화 (Supabase 연동)
 */
async function initJobsDetailPage() {
  const viewContainer = document.getElementById('post-detail-view');
  if (!viewContainer) return;

  try {
    const urlParams = new URLSearchParams(window.location.search);
    const postId = parseInt(urlParams.get('id'));
    if (!postId) throw new Error('잘못된 접근입니다.');

    // 현재 글 본문과 이전/다음글용 가벼운 목록을 함께 불러오기
    const [post, allItems] = await Promise.all([
      db.jobs.getById(postId).catch(() => null),
      db.jobs.getList()
    ]);
    if (!post) throw new Error('게시글을 찾을 수 없습니다.');

    // 조회수 증가 (화면 표시를 기다리게 하지 않음)
    incrementViewCount('jobs', postId);

    // 최신순 정렬로 이전/다음글 계산
    const sortedItems = allItems.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
    const currentIndex = sortedItems.findIndex(item => item.id === postId);
    // 최신순 목록 기준: 이전글 = 더 오래된 글, 다음글 = 더 최근 글
    const prevPost = currentIndex < sortedItems.length - 1 ? sortedItems[currentIndex + 1] : null;
    const nextPost = currentIndex > 0 ? sortedItems[currentIndex - 1] : null;

    const isNotice = post.isnotice || post.isNotice;
    viewContainer.innerHTML = `
      <div class="post-view">
        <div class="post-header">
          <h2>${isNotice ? '<span class="notice-badge-inline">중요</span> ' : jobStatusBadgeHtml(post)}${escapeHtml(post.title)}</h2>
          <div class="post-meta">
            <span><i class="fas fa-user"></i> ${escapeHtml(post.author || '')}</span>
            <span><i class="fas fa-calendar-alt"></i> ${formatKoreaDate(post.date || post.created_at)}</span>
            ${!isNotice && post.close_date ? `<span><i class="fas fa-hourglass-half"></i> 구인 마감 ${escapeHtml(post.close_date)}</span>` : ''}
            <span><i class="fas fa-eye"></i> ${post.views || 0}</span>
          </div>
        </div>
        <div class="post-body">
          <div class="ql-editor">
            ${sanitizeRichText((post.content || post.description || '').replace(/\n/g, '<br>'))}
          </div>
        </div>
        <ul class="post-nav">
          <li>
              <div class="nav-label">이전글</div>
              ${prevPost ? `<a href="community_jobs_detail.html?id=${prevPost.id}" class="nav-title">${escapeHtml(prevPost.title)}</a>` : '<span class="no-post">이전글이 없습니다.</span>'}
          </li>
          <li>
              <div class="nav-label">다음글</div>
              ${nextPost ? `<a href="community_jobs_detail.html?id=${nextPost.id}" class="nav-title">${escapeHtml(nextPost.title)}</a>` : '<span class="no-post">다음글이 없습니다.</span>'}
          </li>
        </ul>
        <div class="post-footer">
          <a href="community_jobs.html" class="list-button">목록</a>
        </div>
      </div>
    `;

    // 첨부파일 링크에 클릭 이벤트 추가 (원본 파일명으로 다운로드)
    const attachmentLinks = viewContainer.querySelectorAll('a[download]');
    attachmentLinks.forEach(link => {
      link.addEventListener('click', async function(e) {
        e.preventDefault();
        // data-original-filename 속성에서 원본 파일명 가져오기
        const originalFileName = this.getAttribute('data-original-filename') || this.getAttribute('download');
        const fileUrl = this.href;
        
        try {
          // 파일 다운로드
          const response = await fetch(fileUrl);
          if (!response.ok) throw new Error('파일을 다운로드할 수 없습니다.');
          
          const blob = await response.blob();
          const downloadUrl = window.URL.createObjectURL(blob);
          
          // 원본 파일명으로 다운로드
          const a = document.createElement('a');
          a.href = downloadUrl;
          a.download = originalFileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          
          // 메모리 정리
          window.URL.revokeObjectURL(downloadUrl);
        } catch (error) {
          console.error('파일 다운로드 오류:', error);
          alert('파일 다운로드 중 오류가 발생했습니다.');
        }
      });
    });
  } catch (error) {
    console.error('취업/구인정보 상세 페이지 초기화 오류:', error);
    viewContainer.innerHTML = '<p style="text-align: center; padding: 4rem;">게시물을 불러오는 데 실패했습니다.</p>';
  }
}

/**
 * 취업/구인정보 글쓰기 페이지 초기화
 */
function initJobsWritePage() {
  const form = document.querySelector('.write-form');
  if (!form) return;

  form.addEventListener('submit', (event) => {
    event.preventDefault(); // 기본 폼 제출 동작을 막음

    const title = document.getElementById('post-title').value;
    const content = document.getElementById('post-content').value;

    if (!title.trim() || !content.trim()) {
      alert('제목과 내용을 모두 입력해주세요.');
      return;
    }

    const localJobs = getLocalJobs();
    // 새 게시물 ID는 1000부터 시작하여 기존 데이터와 충돌 방지
    const maxId = localJobs.reduce((max, job) => Math.max(max, job.id), 999);

    const newPost = {
      id: maxId + 1,
      isNotice: false,
      title: title.trim(),
      author: '방문자',
      date: new Date().toISOString().split('T')[0],
      views: 0,
      content: content.trim()
    };

    const updatedJobs = [...localJobs, newPost];
    saveLocalJobs(updatedJobs);
    
    alert('게시글이 성공적으로 등록되었습니다.');
    
    // 목록 페이지로 리디렉션
    window.location.href = 'community_jobs.html';
  });
}

/**
 * 취업(협력기관) 페이지 초기화
 */
async function initEmploymentPage() {
  const partnersListContainer = document.getElementById('partners-list');
  if (!partnersListContainer) return;

  try {
    const response = await fetch('db.json');
    if (!response.ok) throw new Error('데이터를 불러오지 못했습니다.');
    const db = await response.json();
    const partners = db.partner_hospitals || [];

    if (partners.length === 0) {
      partnersListContainer.innerHTML = '<div class="error-message">등록된 협력기관 정보가 없습니다.</div>';
      return;
    }

    partnersListContainer.innerHTML = partners.map(partner => `
      <div class="partner-card">
        <div class="partner-icon"><i class="${partner.icon}"></i></div>
        <h3>${partner.name}</h3>
        <p>${partner.description}</p>
      </div>
    `).join('');

  } catch (error) {
    console.error('협력기관 페이지 초기화 오류:', error);
    partnersListContainer.innerHTML = '<div class="error-message">정보를 불러오는 중 오류가 발생했습니다.</div>';
  }
}

/**
 * 공지사항 페이지 초기화 (Supabase 연동)
 */
async function initNoticePage() {
  const listContainer = document.getElementById('notice-list');
  if (!listContainer) return;
  showBoardLoading(listContainer);

  try {
    // 목록용 데이터만 가볍게 불러오기 (본문은 내용 검색 때만)
    const allItems = await db.notices.getList();

    let currentPage = 1;
    let itemsPerPage = 10;

    const searchInput = document.getElementById('notice-search-input');
    const searchBtn = document.getElementById('notice-search-btn');
    const paginationContainer = document.getElementById('pagination');
    const totalPostsCounter = document.getElementById('total-posts-counter');
    const searchTypeSelect = document.getElementById('notice-search-type');
    const itemsPerPageSelect = document.getElementById('items-per-page-select');

    function renderList(items, page) {
      // 중요공지 먼저, 그 안에서 최신순, 일반공지도 최신순
      items = [...items].sort((a, b) => {
        if ((b.isnotice || b.isNotice ? 1 : 0) !== (a.isnotice || a.isNotice ? 1 : 0)) {
          return (b.isnotice || b.isNotice ? 1 : 0) - (a.isnotice || a.isNotice ? 1 : 0);
        }
        return (b.date || b.created_at || '').localeCompare(a.date || a.created_at || '');
      });
      const header = listContainer.querySelector('.board-header');
      listContainer.innerHTML = '';
      listContainer.appendChild(header);

      if (items.length === 0) {
        const emptyEl = document.createElement('div');
        emptyEl.innerHTML = `<div style="text-align:center; padding: 3rem 1rem; color: #888;">
          <i class="fas fa-search" style="font-size:2rem; margin-bottom:1rem; display:block; opacity:0.4;"></i>
          <p style="font-size:1rem; margin-bottom:0.8rem;">검색 결과가 없습니다.</p>
          <button onclick="location.reload()" style="padding:0.5rem 1.2rem; border:1px solid #ccc; background:#fff; border-radius:6px; cursor:pointer; font-size:0.9rem;">초기화</button>
        </div>`;
        listContainer.appendChild(emptyEl);
        totalPostsCounter.textContent = `전체 0개`;
        return;
      }

      const start = (page - 1) * itemsPerPage;
      const end = start + itemsPerPage;
      const paginatedItems = items.slice(start, end);

      paginatedItems.forEach((item, index) => {
        const itemNumber = items.length - start - index;
        const row = createRow(item, itemNumber);
        listContainer.appendChild(row);
      });
      totalPostsCounter.textContent = `전체 ${items.length}개`;
    }

    function createRow(item, itemNumber) {
      const isNotice = item.isnotice || item.isNotice;
      const row = document.createElement('div');
      row.className = `board-row${isNotice ? ' notice' : ''}`;
      const isMobile = window.innerWidth <= 768;
      row.innerHTML = `
        <div class="number">${isNotice ? '중요' : itemNumber}</div>
        <div class="title">
          <a href="community_notice_detail.html?id=${item.id}">${escapeHtml(item.title)}</a>${newBadgeHtml(item)}
          ${isMobile ? `<span class="mobile-date">${formatKoreaDate(item.date || item.created_at)}</span>` : ''}
        </div>
        <div class="author">${escapeHtml(item.author || '관리자')}</div>
        <div class="date">${formatKoreaDate(item.date || item.created_at)}</div>
        <div class="views">${item.views || 0}</div>
      `;
      return row;
    }

    function setupPagination(items, page) {
      paginationContainer.innerHTML = '';
      const pageCount = Math.ceil(items.length / itemsPerPage);
      if (pageCount <= 1) return;

      // 이전 페이지 버튼
      if (page > 1) {
        const prevBtn = document.createElement('button');
        prevBtn.innerHTML = '<i class="fas fa-chevron-left"></i>';
        prevBtn.addEventListener('click', () => {
          currentPage = page - 1;
          renderList(items, currentPage);
          setupPagination(items, currentPage);
          const listEl = document.querySelector('#notice-list');
          if (listEl) listEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        paginationContainer.appendChild(prevBtn);
      }

      // 페이지 번호 버튼들
      const startPage = Math.max(1, page - 2);
      const endPage = Math.min(pageCount, page + 2);

      for (let i = startPage; i <= endPage; i++) {
        const pageBtn = document.createElement('button');
        pageBtn.innerText = i;
        if (i === page) pageBtn.classList.add('active');
        pageBtn.addEventListener('click', () => {
          currentPage = i;
          renderList(items, currentPage);
          setupPagination(items, currentPage);
          const listEl = document.querySelector('#notice-list');
          if (listEl) listEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        paginationContainer.appendChild(pageBtn);
      }

      // 다음 페이지 버튼
      if (page < pageCount) {
        const nextBtn = document.createElement('button');
        nextBtn.innerHTML = '<i class="fas fa-chevron-right"></i>';
        nextBtn.addEventListener('click', () => {
          currentPage = page + 1;
          renderList(items, currentPage);
          setupPagination(items, currentPage);
          const listEl = document.querySelector('#notice-list');
          if (listEl) listEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        paginationContainer.appendChild(nextBtn);
      }
    }

    async function performSearch() {
      const searchTerm = searchInput.value.toLowerCase().trim();
      const searchType = searchTypeSelect.value;
      if (searchTerm && searchType !== 'title') {
        try { await ensureBoardBodies(allItems, 'notices', 'content'); }
        catch (e) { console.error('본문 검색용 데이터 로드 오류:', e); }
      }
      const filteredItems = allItems.filter(item => {
        if (!searchTerm) return true;
        const title = (item.title || '').toLowerCase();
        const content = (item.content || '').toLowerCase();
        switch (searchType) {
          case 'title':
            return title.includes(searchTerm);
          case 'content':
            return content.includes(searchTerm);
          case 'title_content':
            return title.includes(searchTerm) || content.includes(searchTerm);
          default:
            return true;
        }
      });
      currentPage = 1;
      renderList(filteredItems, currentPage);
      setupPagination(filteredItems, currentPage);
    }

    // 게시글 개수 변경 이벤트
    itemsPerPageSelect.addEventListener('change', function() {
      itemsPerPage = parseInt(this.value);
      currentPage = 1;
      renderList(allItems, currentPage);
      setupPagination(allItems, currentPage);
    });

    searchBtn.addEventListener('click', performSearch);
    searchInput.addEventListener('keyup', (e) => { if (e.key === 'Enter') performSearch(); });

    // Initial Render
    renderList(allItems, currentPage);
    setupPagination(allItems, currentPage);
  } catch (error) {
    console.error('공지사항 페이지 초기화 오류:', error);
    listContainer.innerHTML += '<p style="text-align: center; padding: 2rem;">게시물을 불러오는 데 실패했습니다.</p>';
  }
}

/**
 * 공지사항 상세 페이지 초기화 (Supabase 연동)
 */
async function initNoticeDetailPage() {
  const detailContainer = document.getElementById('notice-detail-view');
  if (!detailContainer) return;

  try {
    const urlParams = new URLSearchParams(window.location.search);
    const postId = parseInt(urlParams.get('id'));
    if (!postId) throw new Error('잘못된 접근입니다.');

    // 현재 글 본문과 이전/다음글용 가벼운 목록을 함께 불러오기
    const [post, allItems] = await Promise.all([
      db.notices.getById(postId).catch(() => null),
      db.notices.getList()
    ]);
    if (!post) throw new Error('게시글을 찾을 수 없습니다.');

    // 조회수 증가 (화면 표시를 기다리게 하지 않음)
    incrementViewCount('notices', postId);

    // 최신순 정렬로 이전/다음글 계산
    const sortedItems = allItems.sort((a, b) => (b.created_at || b.date || '').localeCompare(a.created_at || a.date || ''));
    const currentIndex = sortedItems.findIndex(item => item.id === postId);
    // 최신순 목록 기준: 이전글 = 더 오래된 글, 다음글 = 더 최근 글
    const prevPost = currentIndex < sortedItems.length - 1 ? sortedItems[currentIndex + 1] : null;
    const nextPost = currentIndex > 0 ? sortedItems[currentIndex - 1] : null;

    // 첨부파일 링크에 download 속성 추가
    let processedContent = post.content;
    if (processedContent) {
      // 첨부파일 링크 찾기 및 download 속성 추가
      processedContent = processedContent.replace(
        /<a href="([^"]*notice-attachments[^"]*)"([^>]*)>\[첨부파일: ([^\]]+)\]<\/a>/g,
        '<a href="$1" download="$3"$2>[첨부파일: $3]</a>'
      );
    }

    const isNotice = post.isnotice || post.isNotice;
    processedContent = sanitizeRichText(processedContent || '');

    // 상세 페이지 HTML 생성
    detailContainer.innerHTML = `
      <div class="post-view">
        <div class="post-header">
          <h2>${isNotice ? '<span class="notice-badge-inline">중요</span> ' : ''}${escapeHtml(post.title)}</h2>
          <div class="post-meta">
            <span><i class="fas fa-user"></i> ${escapeHtml(post.author || '관리자')}</span>
            <span><i class="fas fa-calendar"></i> ${formatKoreaDate(post.date || post.created_at)}</span>
            <span><i class="fas fa-eye"></i> ${post.views || 0}회</span>
          </div>
        </div>
        <div class="post-body">
          <div class="ql-editor">${processedContent}</div>
        </div>
        <ul class="post-nav">
          <li>
            <span class="nav-label">이전글</span>
            <span class="nav-title">${prevPost ? `<a href="community_notice_detail.html?id=${prevPost.id}">${escapeHtml(prevPost.title)}</a>` : '<span class="no-post">이전글이 없습니다.</span>'}</span>
          </li>
          <li>
            <span class="nav-label">다음글</span>
            <span class="nav-title">${nextPost ? `<a href="community_notice_detail.html?id=${nextPost.id}">${escapeHtml(nextPost.title)}</a>` : '<span class="no-post">다음글이 없습니다.</span>'}</span>
          </li>
        </ul>
        <div class="post-footer">
          <a href="community_notice.html" class="list-button">목록으로</a>
        </div>
      </div>
    `;

    // 첨부파일 링크에 클릭 이벤트 추가 (원본 파일명으로 다운로드)
    const attachmentLinks = detailContainer.querySelectorAll('a[download]');
    attachmentLinks.forEach(link => {
      link.addEventListener('click', async function(e) {
        e.preventDefault();
        // data-original-filename 속성에서 원본 파일명 가져오기
        const originalFileName = this.getAttribute('data-original-filename') || this.getAttribute('download');
        const fileUrl = this.href;
        
        try {
          // 파일 다운로드
          const response = await fetch(fileUrl);
          if (!response.ok) throw new Error('파일을 다운로드할 수 없습니다.');
          
          const blob = await response.blob();
          const downloadUrl = window.URL.createObjectURL(blob);
          
          // 원본 파일명으로 다운로드
          const a = document.createElement('a');
          a.href = downloadUrl;
          a.download = originalFileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          
          // 메모리 정리
          window.URL.revokeObjectURL(downloadUrl);
        } catch (error) {
          console.error('파일 다운로드 오류:', error);
          alert('파일 다운로드 중 오류가 발생했습니다.');
        }
      });
    });
  } catch (error) {
    console.error('공지사항 상세 페이지 초기화 오류:', error);
    detailContainer.innerHTML = '<p style="text-align: center; padding: 4rem;">게시물을 불러오는 데 실패했습니다.</p>';
  }
}

/**
 * 홈 화면 갤러리 줄: 최신 갤러리 글의 대표 사진을 옆으로 넘겨 봅니다.
 * 휴대폰은 손가락으로 밀고, PC는 좌우 버튼이나 트랙패드로 넘깁니다.
 */
async function initHomeGallery() {
  const track = document.getElementById('home-gallery-track');
  if (!track) return;
  const section = track.closest('.home-gallery-section');
  const prevBtn = section.querySelector('.home-gallery-nav.prev');
  const nextBtn = section.querySelector('.home-gallery-nav.next');

  let items;
  try {
    items = await window.db.gallery.getLatest(12);
  } catch (e) {
    console.error('홈 갤러리 로드 오류:', e);
    section.hidden = true;
    return;
  }
  items = (items || []).map(item => ({ item, src: parseGalleryImages(item.image)[0] })).filter(x => x.src);
  if (!items.length) { section.hidden = true; return; }

  track.innerHTML = items.map(({ item, src }, i) => `
    <li class="home-gallery-card">
      <a href="community_gallery_detail.html?id=${item.id}">
        <img src="${escapeHtml(galleryThumbUrl(src))}" data-original="${escapeHtml(src)}" alt="${escapeHtml(item.title || '갤러리 사진')}" loading="${i < 4 ? 'eager' : 'lazy'}" decoding="async" draggable="false">
        <span class="home-gallery-caption">
          <span class="home-gallery-title">${escapeHtml(item.title || '')}${newBadgeHtml(item)}</span>
          <span class="home-gallery-date">${formatKoreaDate(item.created_at)}</span>
        </span>
      </a>
    </li>`).join('') + `
    <li class="home-gallery-card home-gallery-card-more">
      <a href="community_gallery.html"><i class="fas fa-images" aria-hidden="true"></i><span>갤러리<br>전체 보기</span></a>
    </li>`;
  track.querySelectorAll('img[data-original]').forEach(img => attachThumbFallback(img, img.dataset.original));

  // 좌우 버튼: 한 번에 보이는 폭의 약 80%만큼 이동, 끝에서는 숨김
  const step = () => Math.max(240, track.clientWidth * 0.8);
  const update = () => {
    const max = track.scrollWidth - track.clientWidth - 8;
    const canScroll = max > 0;
    const atStart = track.scrollLeft <= 8;
    const atEnd = !canScroll || track.scrollLeft >= max;
    prevBtn.hidden = !canScroll || atStart;
    nextBtn.hidden = atEnd;
    section.classList.toggle('at-start', atStart);
    section.classList.toggle('at-end', atEnd);
  };
  prevBtn.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: 'smooth' }));
  nextBtn.addEventListener('click', () => track.scrollBy({ left: step(), behavior: 'smooth' }));
  track.addEventListener('scroll', () => requestAnimationFrame(update), { passive: true });
  window.addEventListener('resize', update);
  track.querySelectorAll('img').forEach(img => img.addEventListener('load', update, { once: true }));
  update();

  // PC 마우스로 끌어서 넘기기 (끌었을 때는 링크 클릭 막기)
  let down = false, startX = 0, startLeft = 0, moved = false;
  track.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    down = true; moved = false; startX = e.clientX; startLeft = track.scrollLeft;
  });
  window.addEventListener('pointermove', e => {
    if (!down) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 5) { moved = true; track.classList.add('is-dragging'); }
    if (moved) track.scrollLeft = startLeft - dx;
  });
  window.addEventListener('pointerup', () => {
    if (!down) return;
    down = false;
    track.classList.remove('is-dragging');
  });
  track.addEventListener('click', e => { if (moved) { e.preventDefault(); moved = false; } }, true);
}

/**
 * 홈페이지 최신 소식 섹션을 초기화합니다.
 */
async function initLatestNews() {
  try {
    console.log('최신 소식 섹션 초기화 시작...');
    initPreviewTabs();
    // 구인정보는 따로 불러와서, 실패해도 공지·Q&A는 그대로 보이게 합니다
    window.db.jobs.getList()
      .then(renderLatestJobs)
      .catch(err => {
        console.error('최신 구인정보 로드 오류:', err);
        const c = document.getElementById('latest-jobs');
        if (c) c.innerHTML = '<div class="news-error"><i class="fas fa-exclamation-triangle"></i><span>구인정보를 불러오는 중 문제가 발생했습니다.</span></div>';
      });
    // Supabase에서 공지사항과 Q&A 데이터를 병렬로 로드
    const [notices, qaData] = await Promise.all([
      window.db.notices.getLatest(5),
      window.db.qa.getLatest(5)
    ]);
    // 공지사항 렌더링
    renderLatestNotices(notices);
    // Q&A 렌더링
    renderLatestQA(qaData);
    console.log('최신 소식 섹션 초기화 완료');
  } catch (error) {
    console.error('최신 소식 로드 중 오류 발생:', error);
    // 에러 상태 표시
    const noticesContainer = document.getElementById('latest-notices');
    const qaContainer = document.getElementById('latest-qa');
    if (noticesContainer) {
      noticesContainer.innerHTML = `
        <div class="news-error">
          <i class="fas fa-exclamation-triangle"></i>
          <span>공지사항을 불러오는 중 문제가 발생했습니다.</span>
        </div>
      `;
    }
    if (qaContainer) {
      qaContainer.innerHTML = `
        <div class="news-error">
          <i class="fas fa-exclamation-triangle"></i>
          <span>Q&A를 불러오는 중 문제가 발생했습니다.</span>
        </div>
      `;
    }
  }
}

/**
 * 공지사항 관련 유틸리티 함수들
 */
function getLocalNotices() {
  const stored = localStorage.getItem('shindongtan_notices');
  return stored ? JSON.parse(stored) : [];
}

function saveLocalNotices(notices) {
  localStorage.setItem('shindongtan_notices', JSON.stringify(notices));
}

function getNoticeViews() {
  const stored = localStorage.getItem('noticeViews');
  return stored ? JSON.parse(stored) : {};
}

function saveNoticeViews(views) {
  localStorage.setItem('noticeViews', JSON.stringify(views));
}

function incrementNoticeView(postId) {
  const views = getNoticeViews();
  views[postId] = (views[postId] || 0) + 1;
  saveNoticeViews(views);
}

// 갤러리 관련 유틸리티 함수들
function getLocalGallery() {
  const stored = localStorage.getItem('shindongtan_gallery');
  return stored ? JSON.parse(stored) : [];
}

function saveLocalGallery(gallery) {
  localStorage.setItem('shindongtan_gallery', JSON.stringify(gallery));
}

function getGalleryViews() {
  const stored = localStorage.getItem('shindongtan_gallery_views');
  return stored ? JSON.parse(stored) : {};
}

function saveGalleryViews(views) {
  localStorage.setItem('shindongtan_gallery_views', JSON.stringify(views));
}

function incrementGalleryView(postId) {
  const views = getGalleryViews();
  views[postId] = (views[postId] || 0) + 1;
  saveGalleryViews(views);
}

/**
 * 최신 공지사항을 렌더링합니다.
 */
function renderLatestNotices(notices) {
  const container = document.getElementById('latest-notices');
  if (!container) return;
  
  if (!notices || notices.length === 0) {
    container.innerHTML = `<div class="loading-message" style="text-align: center; padding: 2rem; color: #777;">등록된 공지사항이 없습니다.</div>`;
    return;
  }
  
  const noticesHTML = notices.map(notice => {
    const title = notice.title || '제목 없음';
    const date = formatKoreaDate(notice.date || notice.created_at) || '';
    const isNotice = !!(notice.isnotice || notice.isNotice);
    
    return `
      <a href="community_notice_detail.html?id=${notice.id || ''}" class="preview-item">
        <div class="preview-item-icon">
          <i class="fas fa-bell"></i>
        </div>
        <div class="preview-item-text">
          <span class="title">${isNotice ? '[공지] ' : ''}${escapeHtml(title)}${newBadgeHtml(notice)}</span>
          <div class="meta">
            <i class="fas fa-calendar-alt"></i>
            <span>${date}</span>
          </div>
        </div>
      </a>
    `;
  }).join('');
  
  container.innerHTML = noticesHTML;
}

/**
 * 최신 Q&A를 렌더링합니다.
 */
function renderLatestQA(qaData) {
  const container = document.getElementById('latest-qa');
  if (!container) return;
  
  if (!qaData || qaData.length === 0) {
    container.innerHTML = `<div class="loading-message" style="text-align: center; padding: 2rem; color: #777;">등록된 Q&A가 없습니다.</div>`;
    return;
  }
  
  const qaHTML = qaData.map(qa => {
    const question = qa.question || '질문 없음';
    
    return `
      <a href="community_qa.html${qa.id != null ? '?q=' + encodeURIComponent(qa.id) : ''}" class="preview-item">
        <div class="preview-item-icon">
          <b>Q</b>
        </div>
        <div class="preview-item-text">
          <span class="title">${escapeHtml(question)}</span>
        </div>
      </a>
    `;
  }).join('');
  
  container.innerHTML = qaHTML;
}

/**
 * 홈 최신 소식: 구인정보 칸 (중요 공지글은 빼고 최신 5개, 진행중/완료 표시)
 */
function renderLatestJobs(jobs) {
  const container = document.getElementById('latest-jobs');
  if (!container) return;
  const items = (jobs || [])
    .filter(j => !(j.isnotice || j.isNotice))
    .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
    .slice(0, 5);
  if (!items.length) {
    container.innerHTML = '<div class="loading-message" style="text-align: center; padding: 2rem; color: #777;">등록된 구인정보가 없습니다.</div>';
    return;
  }
  container.innerHTML = items.map(job => `
      <a href="community_jobs_detail.html?id=${job.id}" class="preview-item${getJobStatus(job) === 'closed' ? ' is-closed' : ''}">
        <div class="preview-item-icon">
          <i class="fas fa-briefcase"></i>
        </div>
        <div class="preview-item-text">
          <span class="title">${jobStatusBadgeHtml(job)}${escapeHtml(job.title || '')}${newBadgeHtml(job)}</span>
          <div class="meta">
            <i class="fas fa-calendar-alt"></i>
            <span>${formatKoreaDate(job.created_at)}</span>${job.close_date ? `<span class="meta-sep">·</span><span>마감 ${escapeHtml(job.close_date)}</span>` : ''}
          </div>
        </div>
      </a>`).join('');
}

/**
 * 홈 최신 소식 탭 (태블릿·휴대폰에서만 보임): 공지사항 / 자주 묻는 질문 / 구인정보
 */
function initPreviewTabs() {
  const tablist = document.querySelector('.preview-tabs');
  if (!tablist || tablist.dataset.ready) return;
  tablist.dataset.ready = '1';
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  const select = (tab, focus) => {
    tabs.forEach(t => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.classList.toggle('is-active', on);
    });
    if (focus) tab.focus();
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', e => {
      let j = null;
      if (e.key === 'ArrowRight') j = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') j = 0;
      else if (e.key === 'End') j = tabs.length - 1;
      if (j !== null) { e.preventDefault(); select(tabs[j], true); }
    });
  });
}

/**
 * 날짜를 포맷팅합니다.
 */
function formatDate(dateString) {
  const date = new Date(dateString);
  const now = new Date();
  const diffTime = Math.abs(now - date);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays === 1) {
    return '오늘';
  } else if (diffDays === 2) {
    return '어제';
  } else if (diffDays <= 7) {
    return `${diffDays - 1}일 전`;
  } else {
    return date.toLocaleDateString('ko-KR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }
}

// 갤러리 썸네일/상세 이미지 렌더링 시 기존 미리보기 모두 삭제
function removeAllGalleryImagePreviews() {
    document.querySelectorAll('.current-image-preview').forEach(el => el.remove());
}

// 기존 renderGalleryImagePreviews 함수(또는 갤러리 이미지 미리보기 렌더링 직전)에 아래 코드 추가 예시:
// removeAllGalleryImagePreviews();
// ...이후 새로 미리보기 렌더링...

// parseGalleryImages 함수는 그대로 유지
function parseGalleryImages(imageField) {
    let images = [];
    if (Array.isArray(imageField)) {
        images = imageField;
    } else if (typeof imageField === 'string') {
        try {
            images = JSON.parse(imageField);
            if (!Array.isArray(images)) images = [images];
        } catch {
            images = [imageField];
        }
    } else {
        images = [];
    }
    return images
        .filter(u => typeof u === 'string')
        .map(u => u.trim())
        .filter(Boolean);
}

/**
 * 갤러리 원본 사진 주소 → 목록용 작은 썸네일 주소
 * 1) 기존 사진: 홈페이지와 함께 배포한 썸네일 (gallery-thumbs.js 목록에 있는 것)
 * 2) 새로 올린 사진: 관리자 페이지가 저장소 gallery-images/thumbs/ 에 함께 저장한 썸네일
 * 3) 해당 없음: 원본 그대로
 */
function galleryThumbUrl(url) {
  if (!url) return '';
  const clean = String(url).trim();
  const m = clean.match(/^(.*\/object\/public\/gallery-images)\/([^/?#]+)\.[A-Za-z0-9]+$/);
  if (!m) return clean;
  let name = m[2];
  try { name = decodeURIComponent(name); } catch (e) {}
  if (window.GALLERY_STATIC_THUMBS && window.GALLERY_STATIC_THUMBS.has(name)) {
    return 'shindongtan/resource/gallery-thumbs/' + encodeURIComponent(name) + '.jpg';
  }
  return m[1] + '/thumbs/' + encodeURIComponent(name) + '.jpg';
}

/** 갤러리 상세용: 기존 사진은 중간 크기 파일, 그 외에는 원본 */
function galleryMediumUrl(url) {
  if (!url) return '';
  const clean = String(url).trim();
  const m = clean.match(/\/object\/public\/gallery-images\/([^/?#]+)\.[A-Za-z0-9]+$/);
  if (!m) return clean;
  let name = m[1];
  try { name = decodeURIComponent(name); } catch (e) {}
  if (window.GALLERY_STATIC_MEDIUM && window.GALLERY_STATIC_MEDIUM.has(name)) {
    return 'shindongtan/resource/gallery-medium/' + encodeURIComponent(name) + '.jpg';
  }
  return clean;
}

/**
 * 갤러리 상세: 사진을 누르면 화면 가득 크게 보기
 * 여러 장이면 좌우 버튼·방향키·손가락 밀기로 넘기고, ✕·Esc·바깥 클릭으로 닫습니다.
 */
function initGalleryLightbox(groupEl) {
  const imgs = [...groupEl.querySelectorAll('img')];
  if (!imgs.length) return;
  let box = document.getElementById('gallery-lightbox');
  if (!box) {
    box = document.createElement('div');
    box.id = 'gallery-lightbox';
    box.className = 'gallery-lightbox';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', '사진 크게 보기');
    box.hidden = true;
    box.innerHTML = `
      <div class="glb-stage">
        <img class="glb-img" alt="">
        <div class="glb-spinner" aria-hidden="true"><i class="fas fa-spinner fa-spin"></i></div>
      </div>
      <div class="glb-counter" aria-live="polite"></div>
      <button type="button" class="glb-btn glb-close" aria-label="닫기"><i class="fas fa-times" aria-hidden="true"></i></button>
      <button type="button" class="glb-btn glb-prev" aria-label="이전 사진"><i class="fas fa-chevron-left" aria-hidden="true"></i></button>
      <button type="button" class="glb-btn glb-next" aria-label="다음 사진"><i class="fas fa-chevron-right" aria-hidden="true"></i></button>`;
    document.body.appendChild(box);
  }
  const bigImg = box.querySelector('.glb-img');
  const counter = box.querySelector('.glb-counter');
  const prevBtn = box.querySelector('.glb-prev');
  const nextBtn = box.querySelector('.glb-next');
  const closeBtn = box.querySelector('.glb-close');
  let index = 0, lastFocus = null;

  const show = i => {
    index = (i + imgs.length) % imgs.length;
    const src = imgs[index];
    box.classList.add('is-loading');
    bigImg.onload = () => box.classList.remove('is-loading');
    bigImg.onerror = () => {
      // 중간 크기 사진이 없으면 원본으로
      if (src.dataset.original && bigImg.src !== src.dataset.original) bigImg.src = src.dataset.original;
      else box.classList.remove('is-loading');
    };
    bigImg.src = src.currentSrc || src.src;
    bigImg.alt = src.alt || '';
    counter.textContent = imgs.length > 1 ? `${index + 1} / ${imgs.length}` : '';
    const multi = imgs.length > 1;
    prevBtn.hidden = !multi;
    nextBtn.hidden = !multi;
    // 다음 사진 미리 받아 두기
    if (multi) { const n = imgs[(index + 1) % imgs.length]; const pre = new Image(); pre.src = n.currentSrc || n.src; }
  };
  const open = i => {
    lastFocus = document.activeElement;
    show(i);
    box.hidden = false;
    document.documentElement.classList.add('glb-open');
    requestAnimationFrame(() => box.classList.add('is-visible'));
    closeBtn.focus();
  };
  const close = () => {
    box.classList.remove('is-visible');
    document.documentElement.classList.remove('glb-open');
    box.hidden = true;
    bigImg.removeAttribute('src');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  };

  imgs.forEach((img, i) => {
    img.classList.add('glb-thumb');
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.setAttribute('aria-label', '사진 크게 보기' + (imgs.length > 1 ? ` (${i + 1}/${imgs.length})` : ''));
    img.addEventListener('click', () => open(i));
    img.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(i); } });
  });

  if (box.dataset.ready) return;
  box.dataset.ready = '1';
  prevBtn.addEventListener('click', e => { e.stopPropagation(); show(index - 1); });
  nextBtn.addEventListener('click', e => { e.stopPropagation(); show(index + 1); });
  closeBtn.addEventListener('click', close);
  box.addEventListener('click', e => { if (e.target === box || e.target.classList.contains('glb-stage')) close(); });
  document.addEventListener('keydown', e => {
    if (box.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft' && imgs.length > 1) show(index - 1);
    else if (e.key === 'ArrowRight' && imgs.length > 1) show(index + 1);
    else if (e.key === 'Tab') {
      // 창 안에서만 포커스 이동
      const f = [...box.querySelectorAll('button:not([hidden])')];
      const k = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(k + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  });
  // 손가락으로 밀어서 넘기기
  let sx = 0, sy = 0, tracking = false;
  box.addEventListener('touchstart', e => { if (e.touches.length !== 1) { tracking = false; return; } tracking = true; sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  box.addEventListener('touchend', e => {
    if (!tracking) return;
    tracking = false;
    const t = e.changedTouches[0];
    const dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && imgs.length > 1) show(index + (dx < 0 ? 1 : -1));
    else if (dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.5) close();
  }, { passive: true });
}

/** 썸네일을 못 불러오면 원본 사진으로 한 번만 대체 */
function attachThumbFallback(img, originalUrl) {
  if (!img || !originalUrl) return;
  img.addEventListener('error', function onErr() {
    img.removeEventListener('error', onErr);
    if (img.src !== originalUrl) img.src = originalUrl;
  });
}

// =============================================================================
// 페이지 로드 시 초기화 함수들
// =============================================================================

// 페이지 초기화는 아래 한 곳(DOMContentLoaded 핸들러)에서만 실행합니다.
// 예전에는 initializePage()가 별도로 있어 모든 페이지 기능이 두 번 실행되었습니다.
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initCopyProtection);
} else {
  initCopyProtection();
}
