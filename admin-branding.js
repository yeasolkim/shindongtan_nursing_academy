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

    function setStatus(id, text) { $(id).textContent = text; }

    function updatePosLabel() {
        $('branding-hero-pos-value').textContent = '(' + $('branding-hero-pos').value + ')';
        $('branding-hero-preview').style.objectPosition = '50% ' + $('branding-hero-pos').value + '%';
    }

    function showSaved() {
        const logo = saved.logo_url || DEFAULT_LOGO;
        if (!draft.logo) $('branding-logo-preview').src = logo;
        if (!draft.favicon) $('branding-favicon-preview').src = saved.favicon_url || logo;
        if (!draft.hero) $('branding-hero-preview').src = heroPreviewUrl(savedHero());
        if (draft.pos == null) $('branding-hero-pos').value = savedPos();
        if (draft.logoText == null) $('branding-logo-text').value = saved.logo_text || '';
        updatePosLabel();

        setStatus('branding-logo-status', saved.logo_url ? '직접 올린 로고를 사용 중입니다.' : '기본 로고를 사용 중입니다.');
        setStatus('branding-favicon-status', saved.favicon_url ? '직접 올린 파비콘을 사용 중입니다.' : '로고를 파비콘으로 사용 중입니다.');
        setStatus('branding-hero-status', saved.hero ? '직접 바꾼 메인 사진을 사용 중입니다.' : '기본 메인 사진을 사용 중입니다.');
        $('branding-logo-reset').disabled = !saved.logo_url;
        $('branding-favicon-reset').disabled = !saved.favicon_url;
        $('branding-hero-reset').disabled = !saved.hero;
    }

    async function load() {
        try { saved = await getSettings(); } catch (e) {
            toast('저장된 홈 화면 설정을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.', 'error');
            saved = {};
        }
        syncCache(saved);
        showSaved();
        document.dispatchEvent(new CustomEvent('home-settings-loaded', { detail: saved }));
    }

    // ── 미리보기 ──────────────────────────────────────────────────
    let device = 'pc';
    let previewStarted = false;

    // 미리보기 iframe 에 덮어쓸 저장 전 값
    function previewOverride() {
        const o = {};
        if (draft.logo) o.logo = draft.logo.url;
        if (draft.logoText != null) o.logoText = draft.logoText;
        if (window.__homeDraft) o.home = window.__homeDraft; // 홈 화면 글·버튼·순서 (admin-home-content.js)
        if (draft.favicon) o.favicon = draft.favicon.url;
        if (draft.hero || draft.pos != null) {
            const base = draft.hero ? { sizes: [{ w: draft.hero.img.naturalWidth, url: draft.hero.url }] } : savedHero();
            o.hero = { sizes: base.sizes, pos: draft.pos != null ? draft.pos : savedPos() };
        }
        return o;
    }
    const hasDraft = () => Object.keys(previewOverride()).length > 0;

    function applyPreview() {
        const frame = $('home-preview-frame');
        const note = $('home-preview-note');
        note.textContent = hasDraft()
            ? '저장 전 미리보기입니다. 아직 홈페이지에는 반영되지 않았습니다.'
            : '지금 홈페이지에 보이는 모습입니다.';
        note.classList.toggle('draft', hasDraft());
        try {
            const w = frame.contentWindow;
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
        const frame = $('home-preview-frame');
        previewStarted = true;
        frame.src = 'index.html?admin-preview=1&t=' + Date.now();
    }

    function startPreview() {
        layoutPreview();
        if (!previewStarted) reloadPreview();
        else applyPreview();
    }

    // ── 파일 선택 ─────────────────────────────────────────────────
    function checkFile(input) {
        const file = input.files[0];
        if (!file) return null;
        if (!file.type.startsWith('image/')) { toast('이미지 파일만 올릴 수 있습니다.', 'error'); input.value = ''; return null; }
        if (file.size > MAX_SOURCE_BYTES) { toast('이미지가 너무 큽니다. 20MB 이하로 선택해 주세요.', 'error'); input.value = ''; return null; }
        return file;
    }
    function clearDraft(kind) {
        const d = draft[kind];
        if (d && d.url) URL.revokeObjectURL(d.url);
        delete draft[kind];
    }

    function bindImagePicker(kind, prepare) {
        const input = $('branding-' + kind + '-file');
        input.addEventListener('change', async () => {
            const file = checkFile(input);
            clearDraft(kind);
            if (!file) { showSaved(); applyPreview(); return; }
            try {
                const p = await prepare(file);
                p.url = URL.createObjectURL(p.blob);
                draft[kind] = p;
                $('branding-' + kind + '-preview').src = p.url;
                applyPreview();
            } catch (err) { toast(err.message, 'error'); input.value = ''; }
        });
    }

    function bindHeroPicker() {
        const input = $('branding-hero-file');
        input.addEventListener('change', async () => {
            const file = checkFile(input);
            clearDraft('hero');
            if (!file) { showSaved(); applyPreview(); return; }
            try {
                const img = await loadImage(file);
                if (img.naturalWidth < img.naturalHeight) toast('세로 사진은 화면에서 위아래가 많이 잘립니다. 가로 사진을 권장합니다.', 'warning');
                else if (img.naturalWidth < 1200) toast('사진이 작아 큰 화면에서 흐려 보일 수 있습니다. 가로 1536px 이상을 권장합니다.', 'warning');
                draft.hero = { file, img, url: URL.createObjectURL(file) };
                $('branding-hero-preview').src = draft.hero.url;
                applyPreview();
            } catch (err) { toast(err.message, 'error'); input.value = ''; }
        });
        $('branding-hero-pos').addEventListener('input', () => {
            draft.pos = Number($('branding-hero-pos').value);
            updatePosLabel();
            applyPreview();
        });
    }

    // ── 저장 / 되돌리기 ───────────────────────────────────────────
    async function withButton(btn, fn) {
        btn.disabled = true;
        const label = btn.textContent;
        btn.textContent = '저장 중...';
        try { await fn(); } finally { btn.textContent = label; btn.disabled = false; }
    }

    async function afterChange(msg) {
        await load();
        if (window.SiteBranding) SiteBranding.apply(document, SiteBranding.readCache());
        reloadPreview();
        toast(msg);
    }

    function bindLogoLike(kind, label) {
        const urlKey = kind + '_url', pathKey = kind + '_path';
        const input = $('branding-' + kind + '-file');
        const btn = $('branding-' + kind + '-save');
        btn.addEventListener('click', () => withButton(btn, async () => {
            const p = draft[kind];
            if (!p) { toast('먼저 이미지 파일을 선택해 주세요.', 'error'); return; }
            try {
                const old = await getSettings();
                const path = kind + '-' + Date.now() + '.' + p.ext;
                const url = await upload(path, p.blob, p.type);
                await setSettings({ [urlKey]: url, [pathKey]: path });
                await removeFiles([old[pathKey]]);
                clearDraft(kind);
                input.value = '';
                await afterChange(label + ' 저장했습니다. 홈페이지에 바로 반영됩니다.');
            } catch (err) {
                console.error(err);
                toast(window.failMsg ? failMsg('저장에 실패했습니다.', err) : '저장에 실패했습니다.', 'error');
            }
        }));
    }

    function bindHeroSave() {
        const btn = $('branding-hero-save');
        btn.addEventListener('click', () => withButton(btn, async () => {
            if (!draft.hero && draft.pos == null) { toast('새 사진을 고르거나 사진 위치를 바꾼 뒤 저장해 주세요.', 'error'); return; }
            try {
                const old = await getSettings();
                const pos = draft.pos != null ? draft.pos : (old.hero && old.hero.pos != null ? old.hero.pos : DEFAULT_HERO.pos);
                let sizes;
                let removeOld = [];
                if (draft.hero) {
                    const stamp = Date.now();
                    const blobs = await prepareHeroSizes(draft.hero.img);
                    sizes = [];
                    for (const b of blobs) {
                        const path = 'hero-' + stamp + '-' + b.w + '.jpg';
                        sizes.push({ w: b.w, url: await upload(path, b.blob, 'image/jpeg'), path });
                    }
                    removeOld = heroPaths(old.hero);
                } else {
                    // 사진은 그대로, 위치만 변경
                    sizes = (old.hero && old.hero.sizes) || DEFAULT_HERO.sizes;
                }
                await setSettings({ hero_image: JSON.stringify({ sizes, pos }) });
                await removeFiles(removeOld);
                clearDraft('hero');
                delete draft.pos;
                $('branding-hero-file').value = '';
                await afterChange('메인 사진을 저장했습니다. 홈페이지에 바로 반영됩니다.');
            } catch (err) {
                console.error(err);
                toast(window.failMsg ? failMsg('저장에 실패했습니다.', err) : '저장에 실패했습니다.', 'error');
            }
        }));
    }

    // 로고 옆 학원 이름: 입력하는 대로 미리보기, 저장 버튼으로 반영 (빈칸이면 표시 안 함)
    function bindLogoText() {
        const input = $('branding-logo-text');
        const btn = $('branding-logo-text-save');
        input.addEventListener('input', () => {
            draft.logoText = input.value.trim() === (saved.logo_text || '') ? null : input.value.trim();
            if (draft.logoText == null) delete draft.logoText;
            applyPreview();
        });
        input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); btn.click(); } });
        btn.addEventListener('click', () => withButton(btn, async () => {
            const text = input.value.trim();
            try {
                if (text) await setSettings({ logo_text: text });
                else await deleteSettings(['logo_text']);
                delete draft.logoText;
                await afterChange(text ? '학원 이름을 저장했습니다. 홈페이지에 바로 반영됩니다.' : '로고 옆 학원 이름을 숨겼습니다.');
            } catch (err) {
                console.error(err);
                toast(window.failMsg ? failMsg('저장에 실패했습니다.', err) : '저장에 실패했습니다.', 'error');
            }
        }));
    }

    function bindReset(kind, ask, done, keys, pathsOf) {
        $('branding-' + kind + '-reset').addEventListener('click', () => {
            const run = async () => {
                try {
                    const old = await getSettings();
                    await deleteSettings(keys);
                    await removeFiles(pathsOf(old));
                    clearDraft(kind);
                    if (kind === 'hero') delete draft.pos;
                    $('branding-' + kind + '-file').value = '';
                    await afterChange(done);
                } catch (err) { console.error(err); toast('되돌리지 못했습니다. 다시 시도해 주세요.', 'error'); }
            };
            if (window.showConfirm) showConfirm(ask, run); else if (confirm(ask)) run();
        });
    }

    // admin-home-content.js 에서 사용
    window.HomePreview = { apply: applyPreview, afterChange, getSettings, setSettings, deleteSettings, withButton };

    // ── 시작 ─────────────────────────────────────────────────────
    function init() {
        if (!$('tab-branding')) return;
        bindHeroPicker();
        bindImagePicker('logo', prepareLogo);
        bindImagePicker('favicon', prepareFavicon);
        bindHeroSave();
        bindLogoText();
        bindLogoLike('logo', '로고를');
        bindLogoLike('favicon', '파비콘을');
        bindReset('hero', '기본 메인 사진으로 되돌릴까요? 올려 둔 사진은 삭제됩니다.', '기본 메인 사진으로 되돌렸습니다.',
            ['hero_image'], old => heroPaths(old.hero));
        bindReset('logo', '기본 로고로 되돌릴까요? 올려 둔 로고 이미지는 삭제됩니다.', '기본 로고로 되돌렸습니다.',
            ['logo_url', 'logo_path'], old => [old.logo_path]);
        bindReset('favicon', '파비콘을 로고와 같게 되돌릴까요? 올려 둔 파비콘 이미지는 삭제됩니다.', '파비콘을 로고와 같게 되돌렸습니다.',
            ['favicon_url', 'favicon_path'], old => [old.favicon_path]);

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

        document.querySelectorAll('.tab-link').forEach(btn => {
            btn.addEventListener('click', () => {
                if (btn.dataset.tab !== 'tab-branding') return;
                load();
                // 탭이 보인 뒤에 크기 계산
                requestAnimationFrame(startPreview);
            });
        });
    }
    init();
})();
