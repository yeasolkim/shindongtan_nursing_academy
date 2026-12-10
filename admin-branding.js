// 관리자 > 홈 화면 관리 탭 (메인 사진·로고·학원 이름·파비콘·미리보기)
// 저장: site_settings 테이블
//   logo_url / logo_path, logo_text, favicon_url / favicon_path
//   hero_image = JSON { sizes: [{ w, url, path }], pos }  (pos: 사진 세로 위치 0~100)
// 파일: Storage 'site-assets' 버킷
(function () {
    const BUCKET = 'site-assets';
    const DEFAULT_LOGO = 'shindongtan/resource/logo.png';
    const DEFAULT_HERO = {
        sizes: [
            { w: 640, url: 'shindongtan/resource/nurse-640.jpg' },
            { w: 1024, url: 'shindongtan/resource/nurse-1024.jpg' },
            { w: 1536, url: 'shindongtan/resource/nurse-1536.jpg' },
        ],
        pos: 28, // style.css .hero-v2-bg 의 기본값 (50% 28%)
    };
    const HERO_WIDTHS = [640, 1024, 1536];
    const HERO_QUALITY = 0.82;
    const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
    const LOGO_MAX_SIDE = 1200;
    const FAVICON_SIDE = 256;
    const DEVICES = { pc: { w: 1280, h: 820 }, mobile: { w: 390, h: 780 } };

    const $ = id => document.getElementById(id);
    const client = () => window.supabaseClient;
    const toast = (msg, type) => (window.showToast ? window.showToast(msg, type) : alert(msg));

    // 관리자 화면 자체의 로고/파비콘에도 적용
    if (window.SiteBranding) { SiteBranding.apply(document); SiteBranding.refresh(); }

    let saved = {};        // 서버에 저장된 값 (getSettings 결과)
    const draft = {};      // 저장 전 선택한 값: { logo: {blob,url,ext,type}, favicon: {...}, hero: { file, img }, pos }

    // ── 이미지 처리 ───────────────────────────────────────────────
    function loadImage(file) {
        return new Promise((resolve, reject) => {
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
            img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('이미지를 읽을 수 없습니다. 다른 파일을 선택해 주세요.')); };
            img.src = url;
        });
    }
    function canvasToBlob(canvas, type, quality) {
        return new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('이미지 변환에 실패했습니다.')), type, quality));
    }
    function drawScaled(img, w, h) {
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);
        return canvas;
    }

    // 로고: SVG/GIF는 그대로, 그 외는 긴 변 1200px 이하 PNG (투명 배경 유지)
    async function prepareLogo(file) {
        if (file.type === 'image/svg+xml' || file.type === 'image/gif') return { blob: file, ext: file.type === 'image/gif' ? 'gif' : 'svg', type: file.type };
        const img = await loadImage(file);
        const scale = Math.min(1, LOGO_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        if (scale === 1 && file.type === 'image/png') return { blob: file, ext: 'png', type: 'image/png' };
        const canvas = drawScaled(img, Math.round(img.naturalWidth * scale), Math.round(img.naturalHeight * scale));
        return { blob: await canvasToBlob(canvas, 'image/png'), ext: 'png', type: 'image/png' };
    }

    // 파비콘: 256x256 정사각형 PNG 안에 비율을 유지해 맞춤 (여백은 투명)
    async function prepareFavicon(file) {
        const img = await loadImage(file);
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = FAVICON_SIDE;
        const scale = Math.min(FAVICON_SIDE / img.naturalWidth, FAVICON_SIDE / img.naturalHeight);
        const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
        canvas.getContext('2d').drawImage(img, (FAVICON_SIDE - w) / 2, (FAVICON_SIDE - h) / 2, w, h);
        return { blob: await canvasToBlob(canvas, 'image/png'), ext: 'png', type: 'image/png' };
    }

    // 메인 사진: 가로 640/1024/1536px JPEG (원본보다 크게 늘리지 않음)
    async function prepareHeroSizes(img) {
        const nw = img.naturalWidth, nh = img.naturalHeight;
        let widths = HERO_WIDTHS.filter(w => w <= nw);
        if (!widths.length) widths = [nw];
        const out = [];
        for (const w of widths) {
            const canvas = drawScaled(img, w, Math.round(nh * w / nw));
            out.push({ w, blob: await canvasToBlob(canvas, 'image/jpeg', HERO_QUALITY) });
        }
        return out;
    }

    // ── 저장소 ────────────────────────────────────────────────────
    async function getSettings() {
        const { data, error } = await client().from('site_settings').select('key,value');
        if (error) throw error;
        const m = {};
        (data || []).forEach(r => { m[r.key] = r.value; });
        try { m.hero = m.hero_image ? JSON.parse(m.hero_image) : null; } catch (e) { m.hero = null; }
        try { m.home = m.home_content ? JSON.parse(m.home_content) : null; } catch (e) { m.home = null; }
        return m;
    }
    async function setSettings(obj) {
        const now = new Date().toISOString();
        const rows = Object.keys(obj).map(key => ({ key, value: obj[key], updated_at: now }));
        const { error } = await client().from('site_settings').upsert(rows);
        if (error) throw error;
    }
    async function deleteSettings(keys) {
        const { error } = await client().from('site_settings').delete().in('key', keys);
        if (error) throw error;
    }
    async function upload(path, blob, type) {
        const { error } = await client().storage.from(BUCKET)
            .upload(path, blob, { contentType: type, cacheControl: '31536000', upsert: false });
        if (error) throw error;
        return client().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    }
    async function removeFiles(paths) {
        paths = (paths || []).filter(Boolean);
        if (!paths.length) return;
        try { await client().storage.from(BUCKET).remove(paths); } catch (e) { /* 정리 실패는 무시 */ }
    }
    function heroPaths(hero) {
        return hero && Array.isArray(hero.sizes) ? hero.sizes.map(x => x.path) : [];
    }
    function syncCache(m) {
        const s = { logo: m.logo_url || '', favicon: m.favicon_url || '', hero: m.hero || null, logoText: m.logo_text || '', home: m.home || null };
        try { localStorage.setItem(window.SiteBranding ? SiteBranding.CACHE_KEY : 'sdn_branding', JSON.stringify(s)); } catch (e) {}
    }

    // ── 화면 표시 ─────────────────────────────────────────────────
    const savedHero = () => saved.hero || DEFAULT_HERO;
    const savedPos = () => (savedHero().pos != null ? savedHero().pos : DEFAULT_HERO.pos);
    const heroPreviewUrl = hero => hero.sizes[Math.min(1, hero.sizes.length - 1)].url;

    function updateHeroPos() {
        $('branding-hero-preview').style.objectPosition = '50% ' + $('branding-hero-pos').value + '%';
    }

    // 저장 안 한 항목은 화면 값을 그대로 두고, 나머지는 서버 값으로 표시
    function showSaved() {
        const logo = saved.logo_url || DEFAULT_LOGO;
        if (!draft.logo) $('branding-logo-preview').src = logo;
        if (!draft.favicon) $('branding-favicon-preview').src = saved.favicon_url || logo;
        if (!draft.hero) $('branding-hero-preview').src = heroPreviewUrl(savedHero());
        if (draft.pos == null) $('branding-hero-pos').value = savedPos();
        if (draft.logoText == null) $('branding-logo-text').value = saved.logo_text || '';
        updateHeroPos();
        renderLogoHistory();
    }

    // ── 이전 로고 ─────────────────────────────────────────────────
    // 저장소의 logo-* 파일(올린 로고는 지우지 않고 남겨 둠) + 기본 로고
    let logoHistory = [];
    async function loadLogoHistory() {
        try {
            const { data, error } = await client().storage.from(BUCKET)
                .list('', { limit: 100, search: 'logo-', sortBy: { column: 'created_at', order: 'desc' } });
            if (error) throw error;
            logoHistory = (data || []).filter(f => /^logo-/.test(f.name)).map(f => ({
                path: f.name,
                url: client().storage.from(BUCKET).getPublicUrl(f.name).data.publicUrl,
            }));
        } catch (e) { console.warn('이전 로고 목록을 불러오지 못했습니다:', e); logoHistory = []; }
        renderLogoHistory();
    }

    function renderLogoHistory() {
        const box = $('logo-history-list');
        if (!box) return;
        box.textContent = '';
        const items = logoHistory.concat([{ path: '', url: DEFAULT_LOGO, isDefault: true }]);
        const currentPath = saved.logo_url ? (saved.logo_path || '') : '';
        const selected = draft.logo ? (draft.logo.existing ? draft.logo.path : null) : undefined;
        items.forEach(it => {
            const isCurrent = it.path === currentPath;
            const isSelected = selected !== undefined && selected === it.path;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'logo-history-item' + (isCurrent ? ' is-current' : '') + (isSelected ? ' is-selected' : '');
            btn.title = it.isDefault ? '처음 로고' : '이 로고로 바꾸기';
            const img = document.createElement('img');
            img.src = it.url;
            img.alt = it.isDefault ? '처음 로고' : '이전 로고';
            img.loading = 'lazy';
            btn.appendChild(img);
            const tagText = isSelected ? '선택됨' : (isCurrent ? '사용 중' : (it.isDefault ? '처음 로고' : ''));
            if (tagText) {
                const tag = document.createElement('span');
                tag.className = 'logo-history-tag';
                tag.textContent = tagText;
                btn.appendChild(tag);
            }
            btn.addEventListener('click', () => pickLogoFromHistory(it, isCurrent));
            box.appendChild(btn);
        });
    }

    function pickLogoFromHistory(it, isCurrent) {
        clearDraft('logo');
        if (!isCurrent) draft.logo = { existing: true, url: it.url, path: it.path, isDefault: !!it.isDefault };
        const url = isCurrent ? (saved.logo_url || DEFAULT_LOGO) : it.url;
        $('branding-logo-preview').src = url;
        if (!draft.favicon && !saved.favicon_url) $('branding-favicon-preview').src = url;
        renderLogoHistory();
        changed();
    }

    async function load() {
        try { saved = await getSettings(); } catch (e) {
            toast('저장된 홈 화면 설정을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.', 'error');
            saved = {};
        }
        syncCache(saved);
        showSaved();
        loadLogoHistory();
        document.dispatchEvent(new CustomEvent('home-settings-loaded', { detail: saved }));
        changed();
    }

    // ── 바뀐 항목 / 저장 바 ───────────────────────────────────────
    function changes() {
        const list = [];
        if (draft.hero || draft.pos != null) list.push('메인 사진');
        if (draft.logo) list.push('로고');
        if (draft.logoText != null) list.push('학원 이름');
        if (draft.favicon) list.push('탭 아이콘');
        if (window.HomeEditor && HomeEditor.isDirty()) list.push('글·버튼·순서');
        return list;
    }

    function updateSaveBar() {
        const list = changes();
        const bar = $('home-save-bar');
        bar.hidden = !list.length;
        $('tab-branding').classList.toggle('has-save-bar', list.length > 0);
        $('home-save-count').textContent = list.length ? '저장하지 않은 변경 ' + list.length + '개' : '';
        $('home-save-list').textContent = list.length ? '· ' + list.join(', ') : '';
        $('branding-hero-preview').parentElement.classList.toggle('is-changed', !!(draft.hero || draft.pos != null));
        $('branding-logo-preview').parentElement.classList.toggle('is-changed', !!draft.logo);
        $('branding-favicon-preview').parentElement.classList.toggle('is-changed', !!draft.favicon);
    }

    // 무엇이든 바뀌면 호출: 저장 바·미리보기 갱신
    function changed() {
        updateSaveBar();
        applyPreview();
    }

    // ── 미리보기 ──────────────────────────────────────────────────
    let device = 'pc';
    let previewStarted = false;

    // 미리보기 iframe 에 덮어쓸 저장 전 값
    function previewOverride() {
        const o = {};
        if (draft.logo) o.logo = draft.logo.url;
        if (draft.logoText != null) o.logoText = draft.logoText;
        if (draft.favicon) o.favicon = draft.favicon.url;
        if (draft.hero || draft.pos != null) {
            const base = draft.hero ? { sizes: [{ w: draft.hero.img.naturalWidth, url: draft.hero.url }] } : savedHero();
            o.hero = { sizes: base.sizes, pos: draft.pos != null ? draft.pos : savedPos() };
        }
        // 홈 화면 글·버튼·순서: 변경이 없어도 현재 편집 상태를 보내야 숨겼다 다시 켠 경우에도 되돌아옴
        if (window.__homeEditing) o.home = window.__homeEditing;
        return o;
    }

    function applyPreview() {
        const dirty = changes().length > 0;
        const note = $('home-preview-note');
        note.textContent = dirty ? '저장 전 미리보기입니다. 아래 저장을 눌러야 홈페이지에 반영됩니다.' : '지금 홈페이지에 보이는 모습입니다.';
        note.classList.toggle('draft', dirty);
        try {
            const w = $('home-preview-frame').contentWindow;
            if (!w || !w.document || !w.SiteBranding) return;
            w.__sbOverride = previewOverride();
            w.SiteBranding.apply(w.document);
        } catch (e) { /* 아직 로드 전 */ }
    }

    function layoutPreview() {
        const wrap = $('home-preview-frame-wrap');
        const frame = $('home-preview-frame');
        const d = DEVICES[device];
        const avail = wrap.parentElement.clientWidth;
        if (!avail) return;
        const scale = Math.min(1, avail / d.w);
        frame.style.width = d.w + 'px';
        frame.style.height = d.h + 'px';
        frame.style.transform = 'scale(' + scale + ')';
        wrap.style.width = Math.round(d.w * scale) + 'px';
        wrap.style.height = Math.round(d.h * scale) + 'px';
    }

    function reloadPreview() {
        previewStarted = true;
        $('home-preview-frame').src = 'index.html?admin-preview=1&t=' + Date.now();
    }

    function startPreview() {
        layoutPreview();
        if (!previewStarted) reloadPreview();
        else applyPreview();
    }

    // ── 고르기 (저장 전) ──────────────────────────────────────────
    function checkFile(input) {
        const file = input.files[0];
        if (!file) return null;
        if (!file.type.startsWith('image/')) { toast('이미지 파일만 올릴 수 있습니다.', 'error'); input.value = ''; return null; }
        if (file.size > MAX_SOURCE_BYTES) { toast('이미지가 너무 큽니다. 20MB 이하로 선택해 주세요.', 'error'); input.value = ''; return null; }
        return file;
    }
    function clearDraft(kind) {
        const d = draft[kind];
        if (d && d.url && d.url.startsWith('blob:')) URL.revokeObjectURL(d.url);
        delete draft[kind];
    }

    function bindImagePicker(kind, prepare) {
        const input = $('branding-' + kind + '-file');
        input.addEventListener('change', async () => {
            const file = checkFile(input);
            input.value = ''; // 같은 파일을 다시 골라도 동작하도록
            if (!file) return;
            try {
                const p = await prepare(file);
                p.url = URL.createObjectURL(p.blob);
                clearDraft(kind);
                draft[kind] = p;
                $('branding-' + kind + '-preview').src = p.url;
                // 탭 아이콘을 따로 안 정했으면 로고 미리보기를 따라감
                if (kind === 'logo' && !draft.favicon && !saved.favicon_url) $('branding-favicon-preview').src = p.url;
                if (kind === 'logo') renderLogoHistory();
                changed();
            } catch (err) { toast(err.message, 'error'); }
        });
    }

    function bindHeroPicker() {
        const input = $('branding-hero-file');
        input.addEventListener('change', async () => {
            const file = checkFile(input);
            input.value = '';
            if (!file) return;
            try {
                const img = await loadImage(file);
                if (img.naturalWidth < img.naturalHeight) toast('세로 사진은 화면에서 위아래가 많이 잘립니다. 가로 사진을 권장합니다.', 'warning');
                else if (img.naturalWidth < 1200) toast('사진이 작아 큰 화면에서 흐려 보일 수 있습니다. 가로 1536px 이상을 권장합니다.', 'warning');
                clearDraft('hero');
                draft.hero = { file, img, url: URL.createObjectURL(file) };
                $('branding-hero-preview').src = draft.hero.url;
                changed();
            } catch (err) { toast(err.message, 'error'); }
        });
        $('branding-hero-pos').addEventListener('input', () => {
            const v = Number($('branding-hero-pos').value);
            if (v === savedPos() && !draft.hero) delete draft.pos; else draft.pos = v;
            updateHeroPos();
            changed();
        });
    }

    function bindLogoText() {
        const input = $('branding-logo-text');
        input.addEventListener('input', () => {
            const v = input.value.trim();
            if (v === (saved.logo_text || '')) delete draft.logoText; else draft.logoText = v;
            changed();
        });
    }

    // ── 저장 / 취소 (한 번에) ─────────────────────────────────────
    async function saveAll() {
        if (!changes().length) return;
        const homeError = window.HomeEditor && HomeEditor.isDirty() ? HomeEditor.validate() : null;
        if (homeError) { toast(homeError, 'error'); return; }

        const old = await getSettings();
        const set = {}, del = [], removeOld = [];
        const stamp = Date.now();

        // 1) 사진 올리기 (실패하면 아무것도 저장하지 않음)
        if (draft.hero || draft.pos != null) {
            const pos = draft.pos != null ? draft.pos : (old.hero && old.hero.pos != null ? old.hero.pos : DEFAULT_HERO.pos);
            let sizes;
            if (draft.hero) {
                sizes = [];
                for (const b of await prepareHeroSizes(draft.hero.img)) {
                    const path = 'hero-' + stamp + '-' + b.w + '.jpg';
                    sizes.push({ w: b.w, url: await upload(path, b.blob, 'image/jpeg'), path });
                }
                removeOld.push(...heroPaths(old.hero));
            } else {
                sizes = (old.hero && old.hero.sizes) || DEFAULT_HERO.sizes; // 위치만 변경
            }
            set.hero_image = JSON.stringify({ sizes, pos });
        }
        for (const kind of ['logo', 'favicon']) {
            const p = draft[kind];
            if (!p) continue;
            if (p.existing) {
                // 이전 로고 목록에서 고름: 올리지 않고 주소만 바꿈 (처음 로고면 설정을 지움)
                if (p.isDefault) del.push('logo_url', 'logo_path');
                else { set.logo_url = p.url; set.logo_path = p.path; }
                continue;
            }
            const path = kind + '-' + stamp + '.' + p.ext;
            set[kind + '_url'] = await upload(path, p.blob, p.type);
            set[kind + '_path'] = path;
            // 로고는 이전 로고 목록에서 다시 고를 수 있도록 파일을 남겨 둠
            if (kind !== 'logo') removeOld.push(old[kind + '_path']);
        }

        // 2) 글 값
        if (draft.logoText != null) {
            if (draft.logoText) set.logo_text = draft.logoText; else del.push('logo_text');
        }
        let homeContent = null;
        if (window.HomeEditor && HomeEditor.isDirty()) {
            homeContent = HomeEditor.content();
            set.home_content = JSON.stringify(homeContent);
        }

        // 3) 한 번에 저장 후 예전 파일 정리
        if (Object.keys(set).length) await setSettings(set);
        if (del.length) await deleteSettings(del);
        await removeFiles(removeOld);

        ['hero', 'logo', 'favicon'].forEach(clearDraft);
        delete draft.pos;
        delete draft.logoText;
        if (homeContent) HomeEditor.markSaved(homeContent);
        await load();
        if (window.SiteBranding) SiteBranding.apply(document, SiteBranding.readCache());
        reloadPreview();
        toast('저장했습니다. 홈페이지에 바로 반영됩니다.');
    }

    function cancelAll() {
        ['hero', 'logo', 'favicon'].forEach(clearDraft);
        delete draft.pos;
        delete draft.logoText;
        if (window.HomeEditor) HomeEditor.discard();
        showSaved();
        changed();
    }

    // admin-home-content.js 에서 사용
    window.HomePreview = { changed };

    // ── 시작 ─────────────────────────────────────────────────────
    function init() {
        if (!$('tab-branding')) return;
        bindHeroPicker();
        bindImagePicker('logo', prepareLogo);
        bindImagePicker('favicon', prepareFavicon);
        bindLogoText();

        const saveBtn = $('home-save-btn');
        saveBtn.addEventListener('click', async () => {
            saveBtn.disabled = true;
            $('home-cancel-btn').disabled = true;
            saveBtn.textContent = '저장 중...';
            try { await saveAll(); }
            catch (err) {
                console.error(err);
                toast(window.failMsg ? failMsg('저장에 실패했습니다.', err) : '저장에 실패했습니다.', 'error');
            } finally {
                saveBtn.textContent = '저장';
                saveBtn.disabled = false;
                $('home-cancel-btn').disabled = false;
            }
        });
        $('home-cancel-btn').addEventListener('click', () => {
            const ask = '저장하지 않은 변경(' + changes().join(', ') + ')을 모두 취소할까요?';
            if (window.showConfirm) showConfirm(ask, cancelAll); else if (confirm(ask)) cancelAll();
        });

        $('home-preview-frame').addEventListener('load', () => {
            applyPreview();
            // 헤더는 비동기로 붙으므로 조금 뒤 한 번 더 적용
            setTimeout(applyPreview, 600);
        });
        $('home-preview-reload').addEventListener('click', reloadPreview);
        document.querySelectorAll('.home-preview-device button').forEach(b => {
            b.addEventListener('click', () => {
                device = b.dataset.device;
                document.querySelectorAll('.home-preview-device button').forEach(x => x.classList.toggle('active', x === b));
                layoutPreview();
            });
        });
        window.addEventListener('resize', () => { if ($('tab-branding').classList.contains('active')) layoutPreview(); });

        // 저장하지 않고 나가려 할 때 경고
        window.addEventListener('beforeunload', e => {
            if (changes().length) { e.preventDefault(); e.returnValue = ''; }
        });

        document.querySelectorAll('.tab-link').forEach(btn => {
            btn.addEventListener('click', () => {
                if (btn.dataset.tab !== 'tab-branding') return;
                load();
                requestAnimationFrame(startPreview); // 탭이 보인 뒤에 크기 계산
            });
        });
    }
    init();
})();
