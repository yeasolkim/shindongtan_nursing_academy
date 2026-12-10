// 관리자 > 로고·아이콘 변경 탭
// site_settings(logo_url / favicon_url, 이전 파일 경로 logo_path / favicon_path) + Storage 'site-assets' 버킷 사용
(function () {
    const BUCKET = 'site-assets';
    const DEFAULT_LOGO = 'shindongtan/resource/logo.png';
    const MAX_SOURCE_BYTES = 10 * 1024 * 1024;
    const LOGO_MAX_SIDE = 1200;
    const FAVICON_SIDE = 256;

    const $ = id => document.getElementById(id);
    const client = () => window.supabaseClient;
    const toast = (msg, type) => (window.showToast ? window.showToast(msg, type) : alert(msg));

    // 관리자 화면 자체의 로고/파비콘에도 적용
    if (window.SiteBranding) { SiteBranding.apply(document); SiteBranding.refresh(); }

    function loadImage(file) {
        return new Promise((resolve, reject) => {
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
            img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('이미지를 읽을 수 없습니다.')); };
            img.src = url;
        });
    }
    function canvasToBlob(canvas, type, quality) {
        return new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('이미지 변환에 실패했습니다.')), type, quality));
    }

    // 로고: SVG는 그대로, 그 외는 긴 변 1200px 이하로 줄임 (투명 배경 유지를 위해 PNG)
    async function prepareLogo(file) {
        if (file.type === 'image/svg+xml' || file.type === 'image/gif') return { blob: file, ext: file.type === 'image/gif' ? 'gif' : 'svg', type: file.type };
        const img = await loadImage(file);
        const scale = Math.min(1, LOGO_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        if (scale === 1 && file.type === 'image/png') return { blob: file, ext: 'png', type: 'image/png' };
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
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

    async function getSettings() {
        const { data, error } = await client().from('site_settings').select('key,value');
        if (error) throw error;
        const m = {};
        (data || []).forEach(r => { m[r.key] = r.value; });
        return m;
    }
    async function setSetting(key, value) {
        const { error } = await client().from('site_settings').upsert({ key, value, updated_at: new Date().toISOString() });
        if (error) throw error;
    }
    async function deleteSetting(key) {
        const { error } = await client().from('site_settings').delete().eq('key', key);
        if (error) throw error;
    }
    async function removeFile(path) {
        if (!path) return;
        try { await client().storage.from(BUCKET).remove([path]); } catch (e) { /* 정리 실패는 무시 */ }
    }

    function syncCache(m) {
        const s = { logo: m.logo_url || '', favicon: m.favicon_url || '' };
        try { localStorage.setItem('sdn_branding', JSON.stringify(s)); } catch (e) {}
        return s;
    }

    async function render() {
        let m = {};
        try { m = await getSettings(); } catch (e) {
            toast('저장된 로고 설정을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.', 'error');
        }
        const logo = m.logo_url || DEFAULT_LOGO;
        $('branding-logo-preview').src = logo;
        $('branding-favicon-preview').src = m.favicon_url || logo;
        $('branding-logo-status').textContent = m.logo_url ? '직접 올린 로고를 사용 중입니다.' : '기본 로고를 사용 중입니다.';
        $('branding-favicon-status').textContent = m.favicon_url ? '직접 올린 파비콘을 사용 중입니다.' : '로고를 파비콘으로 사용 중입니다.';
        $('branding-logo-reset').disabled = !m.logo_url;
        $('branding-favicon-reset').disabled = !m.favicon_url;
        syncCache(m);
        return m;
    }

    // 선택한 파일 미리보기
    function bindPreview(inputId, previewId, prepare) {
        $(inputId).addEventListener('change', async e => {
            const file = e.target.files[0];
            if (!file) return;
            if (!file.type.startsWith('image/')) { toast('이미지 파일만 올릴 수 있습니다.', 'error'); e.target.value = ''; return; }
            if (file.size > MAX_SOURCE_BYTES) { toast('이미지가 너무 큽니다. 10MB 이하로 선택해 주세요.', 'error'); e.target.value = ''; return; }
            try {
                const p = await prepare(file);
                $(previewId).src = URL.createObjectURL(p.blob);
            } catch (err) { toast(err.message, 'error'); e.target.value = ''; }
        });
    }

    function bindSave(kind, prepare) {
        const urlKey = kind + '_url', pathKey = kind + '_path';
        const input = $('branding-' + kind + '-file');
        const saveBtn = $('branding-' + kind + '-save');
        saveBtn.addEventListener('click', async () => {
            const file = input.files[0];
            if (!file) { toast('먼저 이미지 파일을 선택해 주세요.', 'error'); return; }
            saveBtn.disabled = true;
            try {
                const old = await getSettings();
                const p = await prepare(file);
                const path = kind + '-' + Date.now() + '.' + p.ext;
                const { error } = await client().storage.from(BUCKET)
                    .upload(path, p.blob, { contentType: p.type, cacheControl: '31536000', upsert: false });
                if (error) throw error;
                const url = client().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
                await setSetting(urlKey, url);
                await setSetting(pathKey, path);
                await removeFile(old[pathKey]);
                input.value = '';
                await render();
                if (window.SiteBranding) SiteBranding.apply(document, SiteBranding.readCache());
                toast((kind === 'logo' ? '로고를' : '파비콘을') + ' 저장했습니다. 홈페이지에 바로 반영됩니다.');
            } catch (err) {
                toast((window.failMsg ? failMsg('저장에 실패했습니다.', err) : '저장에 실패했습니다.'), 'error');
                console.error(err);
            } finally { saveBtn.disabled = false; }
        });
        $('branding-' + kind + '-reset').addEventListener('click', () => {
            const ask = kind === 'logo' ? '기본 로고로 되돌릴까요? 올려 둔 로고 이미지는 삭제됩니다.' : '파비콘을 로고와 같게 되돌릴까요? 올려 둔 파비콘 이미지는 삭제됩니다.';
            const done = kind === 'logo' ? '기본 로고로 되돌렸습니다.' : '파비콘을 로고와 같게 되돌렸습니다.';
            const run = async () => {
                try {
                    const old = await getSettings();
                    await deleteSetting(urlKey);
                    await deleteSetting(pathKey);
                    await removeFile(old[pathKey]);
                    input.value = '';
                    await render();
                    toast(done);
                } catch (err) { toast('되돌리지 못했습니다. 다시 시도해 주세요.', 'error'); console.error(err); }
            };
            if (window.showConfirm) showConfirm(ask, run); else run();
        });
    }

    function init() {
        if (!$('tab-branding')) return;
        bindPreview('branding-logo-file', 'branding-logo-preview', prepareLogo);
        bindPreview('branding-favicon-file', 'branding-favicon-preview', prepareFavicon);
        bindSave('logo', prepareLogo);
        bindSave('favicon', prepareFavicon);
        document.querySelectorAll('.tab-link').forEach(btn => {
            btn.addEventListener('click', () => { if (btn.dataset.tab === 'tab-branding') render(); });
        });
    }
    init();
})();
