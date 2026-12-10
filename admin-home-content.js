// 관리자 > 홈 화면 관리 > 홈 화면 글·버튼·순서
// site_settings.home_content (JSON) 편집. 화면 반영 규칙은 home-content.js, 미리보기·저장은 admin-branding.js(HomePreview)
(function () {
    const card = document.getElementById('home-content-card');
    if (!card || !window.HomeContent) return;

    const HC = window.HomeContent;
    const D = HC.DEFAULTS;
    const MAX_LINKS = 8, MAX_SOCIAL = 8, MAX_BUTTONS = 3, MAX_STATS = 3;
    const toast = (msg, type) => (window.showToast ? window.showToast(msg, type) : alert(msg));
    const clone = o => JSON.parse(JSON.stringify(o));

    // 저장된 값 + 기본값 (빠진 항목은 기본값으로)
    function withDefaults(home) {
        const h = home && typeof home === 'object' ? home : {};
        const out = clone(D);
        ['order', 'hidden', 'links'].forEach(k => { if (Array.isArray(h[k])) out[k] = clone(h[k]); });
        if (h.hero) Object.assign(out.hero, clone(h.hero));
        if (h.gallery) Object.assign(out.gallery, clone(h.gallery));
        if (h.news) Object.assign(out.news, clone(h.news));
        if (h.social) Object.assign(out.social, clone(h.social));
        D.order.forEach(n => { if (out.order.indexOf(n) < 0) out.order.push(n); });
        out.order = out.order.filter(n => HC.SECTION_NAMES[n]);
        if (!Array.isArray(out.hero.stats)) out.hero.stats = [];
        if (!Array.isArray(out.hero.buttons)) out.hero.buttons = [];
        if (!Array.isArray(out.social.items)) out.social.items = [];
        out.hero.stats = out.hero.stats.slice(0, MAX_STATS);
        while (out.hero.stats.length < MAX_STATS) out.hero.stats.push({ label: '', desc: '' }); // 입력칸 3개 고정
        return out;
    }

    let savedHome = null;   // 서버 값 (null = 기본 내용 사용 중)
    let state = withDefaults(null);

    // ── 작은 DOM 도우미 ───────────────────────────────────────────
    function el(tag, attrs, children) {
        const e = document.createElement(tag);
        Object.entries(attrs || {}).forEach(([k, v]) => {
            if (k === 'class') e.className = v;
            else if (k === 'text') e.textContent = v;
            else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
            else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
        });
        (children || []).forEach(c => c && e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c));
        return e;
    }

    // obj[key] 에 연결된 입력칸
    function field(label, obj, key, opts) {
        opts = opts || {};
        let input;
        if (opts.options) {
            input = el('select', {}, opts.options.map(([v, t]) => el('option', { value: v, text: t })));
            input.value = obj[key] || opts.options[0][0];
        } else {
            input = el('input', { type: 'text', maxlength: opts.max || 60, placeholder: opts.placeholder || '' });
            input.value = obj[key] || '';
        }
        input.addEventListener(opts.options ? 'change' : 'input', () => {
            obj[key] = input.value;
            changed();
        });
        return el('label', { class: 'hc-field' + (opts.wide ? ' wide' : '') }, [el('span', { text: label }), input]);
    }

    // 목록 한 줄의 ↑ ↓ 삭제 버튼
    function rowTools(list, i, onDone) {
        const btn = (icon, title, disabled, fn) => el('button', { type: 'button', class: 'hc-icon-btn', title, 'aria-label': title, disabled, onclick: fn }, [el('i', { class: 'fas ' + icon })]);
        return el('div', { class: 'hc-row-tools' }, [
            btn('fa-arrow-up', '위로', i === 0, () => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; onDone(); }),
            btn('fa-arrow-down', '아래로', i === list.length - 1, () => { [list[i + 1], list[i]] = [list[i], list[i + 1]]; onDone(); }),
            onDone.noDelete ? null : btn('fa-trash-alt', '삭제', false, () => { list.splice(i, 1); onDone(); }),
        ]);
    }

    // 항목 목록 편집기 (추가·삭제·순서)
    function listEditor(list, renderRow, opts) {
        const box = el('div', { class: 'hc-list' });
        function draw() {
            box.textContent = '';
            const redraw = () => { draw(); changed(); };
            list.forEach((item, i) => {
                box.appendChild(el('div', { class: 'hc-row' }, [
                    el('div', { class: 'hc-row-num', text: String(i + 1) }),
                    el('div', { class: 'hc-row-fields' }, renderRow(item, i)),
                    rowTools(list, i, redraw),
                ]));
            });
            if (!list.length) box.appendChild(el('p', { class: 'hc-empty', text: opts.empty }));
            box.appendChild(el('button', {
                type: 'button', class: 'hc-add-btn', disabled: list.length >= opts.max,
                onclick: () => { list.push(opts.newItem()); redraw(); },
            }, [el('i', { class: 'fas fa-plus' }), ' ' + opts.addLabel + (list.length >= opts.max ? ' (최대 ' + opts.max + '개)' : '')]));
        }
        draw();
        return box;
    }

    function group(title, desc, body, open) {
        return el('details', { class: 'hc-group', open: !!open }, [
            el('summary', {}, [el('span', { class: 'hc-group-title', text: title }), desc ? el('span', { class: 'hc-group-desc', text: desc }) : null]),
            el('div', { class: 'hc-group-body' }, body),
        ]);
    }

    const LINK_HINT = '사이트 안 페이지는 파일 이름(예: academy_location.html), 바깥 사이트는 https://로 시작, 전화는 tel:031-8003-2456';

    // ── 각 구역 편집 화면 ─────────────────────────────────────────
    function orderEditor() {
        const box = el('div', { class: 'hc-list' });
        function draw() {
            box.textContent = '';
            box.appendChild(el('div', { class: 'hc-row hc-row-fixed' }, [
                el('div', { class: 'hc-row-num', text: '★' }),
                el('div', { class: 'hc-row-fields' }, [el('strong', { text: '메인 사진·문구' }), el('span', { class: 'hc-muted', text: ' (항상 맨 위)' })]),
            ]));
            state.order.forEach((name, i) => {
                const hidden = state.hidden.indexOf(name) >= 0;
                const cb = el('input', { type: 'checkbox' });
                cb.checked = !hidden;
                cb.addEventListener('change', () => {
                    state.hidden = state.hidden.filter(n => n !== name);
                    if (!cb.checked) state.hidden.push(name);
                    draw(); changed();
                });
                const redraw = () => { draw(); changed(); };
                redraw.noDelete = true;
                box.appendChild(el('div', { class: 'hc-row' + (hidden ? ' is-hidden' : '') }, [
                    el('div', { class: 'hc-row-num', text: String(i + 1) }),
                    el('div', { class: 'hc-row-fields hc-order-name' }, [
                        el('strong', { text: HC.SECTION_NAMES[name] }),
                        el('label', { class: 'hc-check' }, [cb, ' 보이기']),
                    ]),
                    rowTools(state.order, i, redraw),
                ]));
            });
        }
        draw();
        return box;
    }

    function heroEditor() {
        const h = state.hero;
        return [
            field('큰 제목', h, 'title', { max: 60, wide: true }),
            field('작은 제목', h, 'subtitle', { max: 80, wide: true }),
            el('p', { class: 'hc-sub', text: '강조 문구 (최대 3개, 굵은 글씨를 비우면 그 칸은 숨겨집니다)' }),
            ...h.stats.slice(0, MAX_STATS).map((s, i) => el('div', { class: 'hc-pair' }, [
                field((i + 1) + '. 굵은 글씨', s, 'label', { max: 30 }),
                field('설명', s, 'desc', { max: 40 }),
            ])),
            el('p', { class: 'hc-sub', text: '버튼 (최대 3개)' }),
            listEditor(h.buttons, b => [
                field('버튼 글자', b, 'text', { max: 20 }),
                field('모양', b, 'style', { options: [['kakao', '노란색 (말풍선 아이콘)'], ['outline', '흰 테두리 (화살표)']] }),
                field('연결 주소', b, 'url', { max: 300, wide: true, placeholder: LINK_HINT }),
            ], { max: MAX_BUTTONS, addLabel: '버튼 추가', empty: '버튼이 없습니다.', newItem: () => ({ text: '', url: '', style: 'outline' }) }),
        ];
    }

    function linksEditor() {
        return [
            el('p', { class: 'hc-hint', text: LINK_HINT }),
            listEditor(state.links, c => [
                field('아이콘', c, 'icon', { options: HC.ICONS }),
                field('제목', c, 'title', { max: 20 }),
                field('설명', c, 'desc', { max: 40 }),
                field('연결 주소', c, 'url', { max: 300, wide: true }),
            ], { max: MAX_LINKS, addLabel: '카드 추가', empty: '카드가 없습니다. 이 구역을 숨기려면 위의 구역 순서에서 보이기를 끄세요.', newItem: () => ({ icon: 'fa-link', title: '', desc: '', url: '' }) }),
        ];
    }

    function headingEditor(obj) {
        return [field('제목', obj, 'title', { max: 40, wide: true }), field('설명', obj, 'subtitle', { max: 80, wide: true })];
    }

    function socialEditor() {
        const types = Object.entries(HC.SOCIAL_TYPES).map(([k, v]) => [k, v.label]);
        return [
            ...headingEditor(state.social),
            el('p', { class: 'hc-sub', text: '버튼' }),
            listEditor(state.social.items, it => [
                field('종류 (아이콘·색)', it, 'type', { options: types }),
                field('버튼 이름', it, 'name', { max: 20 }),
                field('연결 주소', it, 'url', { max: 300, wide: true }),
            ], { max: MAX_SOCIAL, addLabel: 'SNS 버튼 추가', empty: '버튼이 없습니다.', newItem: () => ({ type: 'etc', name: '', url: '' }) }),
        ];
    }

    // ── 화면 그리기 ───────────────────────────────────────────────
    // 저장·취소는 탭 아래 공통 바(admin-branding.js)에서 한 번에 처리합니다.
    const body = el('div');

    function render() {
        // 열려 있던 묶음 유지
        const open = Array.from(body.querySelectorAll('details')).map(d => d.open);
        body.textContent = '';
        const groups = [
            group('구역 순서·보이기', '홈 화면 구역의 위아래 순서를 바꾸거나 숨깁니다', [orderEditor()], true),
            group('메인 문구·버튼', '메인 사진 위 큰 제목, 강조 문구, 버튼', heroEditor()),
            group('바로가기 카드', '메인 사진 아래 아이콘 카드', linksEditor()),
            group('갤러리 제목', '사진은 갤러리 관리에서 올립니다', headingEditor(state.gallery)),
            group('최신 소식 제목', '글은 공지사항·FAQ·구인 게시판에서 씁니다', headingEditor(state.news)),
            group('SNS 바로가기', '맨 아래 카카오톡·인스타그램 등 버튼', socialEditor()),
        ];
        groups.forEach((g, i) => { if (open.length) g.open = open[i]; body.appendChild(g); });
    }

    const isDirty = () => JSON.stringify(state) !== JSON.stringify(withDefaults(savedHome));

    // 미리보기에는 변경 여부와 상관없이 항상 현재 편집 상태를 보냄
    function syncPreviewState() { window.__homeEditing = clone(state); }

    function changed() {
        syncPreviewState();
        if (window.HomePreview) HomePreview.changed();
    }

    // 저장 전 정리: 빈 줄 제거
    function cleaned() {
        const c = clone(state);
        c.hero.stats = c.hero.stats.filter(s => String(s.label || '').trim() || String(s.desc || '').trim());
        c.hero.buttons = c.hero.buttons.filter(b => String(b.text || '').trim());
        c.links = c.links.filter(x => String(x.title || '').trim());
        c.social.items = c.social.items.filter(x => String(x.name || '').trim());
        return c;
    }
    function validate() {
        const c = cleaned();
        const items = [].concat(c.hero.buttons, c.links, c.social.items);
        const bad = items.filter(x => { const u = String(x.url || '').trim(); return !u || HC.safeUrl(u) === '#'; });
        if (bad.length) return '연결 주소가 비어 있거나 잘못된 항목이 있습니다: ' + bad.map(x => x.text || x.title || x.name).join(', ');
        return null;
    }

    function resetTo(home) {
        savedHome = home || null;
        state = withDefaults(savedHome);
        syncPreviewState();
        render();
    }

    // admin-branding.js 공통 저장 바에서 사용
    window.HomeEditor = {
        isDirty,
        validate,
        content: cleaned,
        discard() { resetTo(savedHome); },
        markSaved(home) { resetTo(home); },
    };

    card.appendChild(el('h3', { text: '홈 화면 글·버튼·순서' }));
    card.appendChild(el('p', { class: 'branding-help', text: '항목을 펼쳐 고치면 오른쪽 미리보기에 바로 보입니다.' }));
    card.appendChild(body);
    syncPreviewState();
    render();

    // 탭을 열 때 서버 값으로 다시 그림 (저장 안 한 변경이 있으면 유지)
    document.addEventListener('home-settings-loaded', e => {
        const home = e.detail && e.detail.home ? e.detail.home : null;
        if (!isDirty()) resetTo(home);
        else savedHome = home;
    });
})();
