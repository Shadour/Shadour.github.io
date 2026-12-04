/*
 * Portfolio admin panel.
 *
 * - Edits the same data/portfolio.json the public site reads.
 * - Every change is auto-saved as a draft in this browser (localStorage).
 * - "Preview" opens the site with ?preview, which renders the draft live.
 * - "Publish" commits the JSON to your GitHub repository through the GitHub
 *   REST API, using a fine-grained personal access token that never leaves
 *   this browser (it is only sent to api.github.com).
 */
(function () {
  'use strict';

  const PF = window.PF;
  const K = PF.KEYS;
  const DATA_PATH = 'data/portfolio.json';
  const UPLOAD_DIR = 'assets/uploads';
  const DEFAULT_REPO = { owner: 'Shadour', repo: 'Shadour.github.io' };
  const MD_HINT = 'Formatting: **bold**, *italic*, [link text](https://…), "- " for lists, "## " for headings. Leave a blank line between paragraphs.';
  const ACCENTS = ['#ff4f1f', '#6d4aff', '#2563eb', '#0891b2', '#0d9488', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#db2777', '#9333ea'];

  /* ================================================================ DOM */
  const $ = (sel, root) => (root || document).querySelector(sel);

  function h(tag, attrs) {
    const el = document.createElement(tag);
    let value;
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'value') value = v;
        else if (k === 'html') el.innerHTML = v;
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (let i = 2; i < arguments.length; i++) append(el, arguments[i]);
    if (value !== undefined) el.value = value;
    return el;
  }
  function append(el, kid) {
    if (kid == null || kid === false || kid === '') return;
    if (Array.isArray(kid)) { kid.forEach(k => append(el, k)); return; }
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }

  const tpl = document.createElement('template');
  function ic(name, cls) {
    tpl.innerHTML = PF.icon(name, cls);
    return tpl.content.firstElementChild;
  }
  function hydrateIcons(root) {
    (root || document).querySelectorAll('[data-icon]').forEach(el => el.replaceWith(ic(el.getAttribute('data-icon'), el.className)));
  }

  /* ============================================================== State */
  const S = {
    data: null,              // working copy (the draft)
    base: '',                // JSON of what is published
    panel: 'dashboard',
    open: new WeakSet(),     // expanded list items
    notices: [],
    busy: false,
    msg: { message: '' }
  };
  const previewCache = new Map(); // uploaded path -> object URL (until the site redeploys)
  let fieldSeq = 0;

  const toJSON = d => JSON.stringify(d, null, 2);
  // Key-order independent fingerprint, used for every "has it changed?" comparison.
  const canon = d => JSON.stringify(d, (k, v) => (v && typeof v === 'object' && !Array.isArray(v)
    ? Object.keys(v).sort().reduce((o, key) => { o[key] = v[key]; return o; }, {})
    : v));
  const parse = raw => {
    if (!raw) return null;
    try { return PF.normalize(JSON.parse(raw)); } catch (e) { return null; }
  };
  const isDirty = () => !!S.data && canon(S.data) !== S.base;
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const lsDel = k => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } };

  let saveTimer = null;
  function changed() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveDraft, 250);
    setStatus('saving');
  }
  function saveDraft() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!S.data) return;
    if (!lsSet(K.draft, toJSON(S.data))) {
      toast('Could not save the draft in this browser (storage full or blocked).', 'error');
    }
    lsSet(K.draftTime, String(Date.now()));
    updateStatus();
  }

  /* ============================================================= GitHub */
  function guessRepo() {
    const m = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i);
    if (m) {
      const first = location.pathname.split('/').filter(Boolean)[0];
      const isProjectSite = first && !/\.html?$/i.test(first);
      return { owner: m[1], repo: isProjectSite ? first : m[1] + '.github.io' };
    }
    return Object.assign({}, DEFAULT_REPO);
  }

  function ghError(status, body) {
    const m = body && body.message ? ' (' + body.message + ')' : '';
    switch (status) {
      case 401: return 'GitHub rejected the token. It may be wrong, expired or revoked' + m + '.';
      case 403: return 'GitHub refused the request. Make sure the token has "Contents: Read and write" access to this repository' + m + '.';
      case 404: return 'Repository or file not found. Check the owner, repository name, branch and that the token can access this repository' + m + '.';
      case 409: return 'The file changed on GitHub at the same time. Please try again' + m + '.';
      case 422: return 'GitHub could not process the request' + m + '.';
      default: return 'GitHub error ' + status + m + '.';
    }
  }

  const enc = encodeURIComponent;
  const GH = {
    owner: '', repo: '', branch: '', token: '', remember: false, login: '',

    load() {
      const guess = guessRepo();
      let c = {};
      try { c = JSON.parse(lsGet(K.gh) || '{}') || {}; } catch (e) { c = {}; }
      this.owner = c.owner || guess.owner;
      this.repo = c.repo || guess.repo;
      this.branch = c.branch || '';
      this.login = c.login || '';
      let ss = null;
      try { ss = sessionStorage.getItem(K.token); } catch (e) { /* ignore */ }
      const ls = lsGet(K.token);
      this.token = ss || ls || '';
      this.remember = !!ls;
    },

    save() {
      lsSet(K.gh, JSON.stringify({ owner: this.owner, repo: this.repo, branch: this.branch, login: this.login }));
      lsDel(K.token);
      try { sessionStorage.removeItem(K.token); } catch (e) { /* ignore */ }
      if (this.token) {
        if (this.remember) lsSet(K.token, this.token);
        else { try { sessionStorage.setItem(K.token, this.token); } catch (e) { /* ignore */ } }
      }
    },

    get connected() { return !!(this.token && this.owner && this.repo); },

    async api(path, opts) {
      opts = opts || {};
      const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
      if (this.token) headers.Authorization = 'Bearer ' + this.token;
      if (opts.body) headers['Content-Type'] = 'application/json';
      let res;
      try {
        res = await fetch('https://api.github.com' + path, {
          method: opts.method || 'GET',
          headers: headers,
          body: opts.body ? JSON.stringify(opts.body) : undefined,
          cache: 'no-store'
        });
      } catch (e) {
        throw new Error('Could not reach GitHub. Check your internet connection.');
      }
      if (res.status === 404 && opts.allow404) return null;
      const body = res.status === 204 ? null : await res.json().catch(() => null);
      if (!res.ok) {
        const err = new Error(ghError(res.status, body));
        err.status = res.status;
        throw err;
      }
      return body;
    },

    repoPath() { return '/repos/' + enc(this.owner) + '/' + enc(this.repo); },
    contentsPath(p) { return this.repoPath() + '/contents/' + p.split('/').map(enc).join('/'); },

    async getFile(p) {
      const q = this.branch ? '?ref=' + enc(this.branch) : '';
      const f = await this.api(this.contentsPath(p) + q, { allow404: true });
      if (!f) return null;
      if (Array.isArray(f)) throw new Error(p + ' is a folder, not a file.');
      let text = null;
      if (f.content) text = b64ToText(f.content);
      else if (f.sha) {
        // Files over 1 MB come without content; fetch the blob instead.
        const blob = await this.api(this.repoPath() + '/git/blobs/' + f.sha);
        text = b64ToText(blob.content);
      }
      return { sha: f.sha, text: text };
    },

    putFile(p, b64, message, sha) {
      const body = { message: message, content: b64 };
      if (sha) body.sha = sha;
      if (this.branch) body.branch = this.branch;
      return this.api(this.contentsPath(p), { method: 'PUT', body: body });
    }
  };

  function siteUrl() {
    const o = GH.owner.toLowerCase();
    return GH.repo.toLowerCase() === o + '.github.io' ? 'https://' + o + '.github.io/' : 'https://' + o + '.github.io/' + GH.repo + '/';
  }

  /* ------------------------------------------------------------ Base64 */
  function bytesToB64(bytes) {
    let bin = '';
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
    return btoa(bin);
  }
  const textToB64 = s => bytesToB64(new TextEncoder().encode(s));
  function b64ToText(b64) {
    const bin = atob(String(b64).replace(/\s/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  async function blobToB64(blob) { return bytesToB64(new Uint8Array(await blob.arrayBuffer())); }

  /* ============================================================ Uploads */
  const previewSrc = v => previewCache.get(v) || PF.safeUrl(v) || '';

  function extFor(type, name) {
    const map = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'image/avif': 'avif', 'application/pdf': 'pdf' };
    if (map[type]) return map[type];
    const m = String(name || '').match(/\.([a-z0-9]{1,5})$/i);
    return m ? m[1].toLowerCase() : 'bin';
  }

  async function shrinkImage(file, max) {
    max = max || 1800;
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
      if (scale === 1 && file.size < 700 * 1024) { if (bmp.close) bmp.close(); return file; }
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * scale);
      c.height = Math.round(bmp.height * scale);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      if (bmp.close) bmp.close();
      const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const out = await new Promise(resolve => c.toBlob(resolve, type, 0.85));
      return out && out.size < file.size ? out : file;
    } catch (e) {
      return file;
    }
  }

  async function uploadFile(file, btn) {
    if (!GH.connected) {
      toast('Connect your GitHub account first (Publish & backup) to upload files. You can also paste an image URL.', 'warn', { action: 'Connect', fn: () => show('publish'), duration: 8000 });
      return null;
    }
    try {
      let blob = file;
      if (/^image\/(jpeg|png|webp)$/.test(file.type)) blob = await shrinkImage(file);
      if (blob.size > 20 * 1024 * 1024) { toast('That file is too large (maximum 20 MB).', 'error'); return null; }
      setBusy(btn, true, 'Uploading…');
      const ext = extFor(blob.type || file.type, file.name);
      const base = PF.slugify(file.name.replace(/\.[^.]+$/, '')) || 'file';
      const path = UPLOAD_DIR + '/' + Date.now().toString(36) + '-' + base + '.' + ext;
      await GH.putFile(path, await blobToB64(blob), 'Upload ' + file.name + ' via portfolio admin');
      previewCache.set(path, URL.createObjectURL(blob));
      toast('Uploaded ' + file.name + '. Publish to show it on your site.', 'success');
      return path;
    } catch (e) {
      toast('Upload failed: ' + e.message, 'error', { duration: 9000 });
      return null;
    } finally {
      setBusy(btn, false);
    }
  }

  /* ============================================================= Chrome */
  function setBusy(btn, busy, label) {
    if (!btn) return;
    if (busy) {
      if (!btn.dataset.html) btn.dataset.html = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '';
      btn.append(h('span', { class: 'spinner sm' }));
      if (label) btn.append(h('span', null, label));
    } else if (btn.dataset.html) {
      btn.innerHTML = btn.dataset.html;
      delete btn.dataset.html;
      btn.disabled = false;
    }
  }

  function toast(msg, type, opts) {
    type = type || 'info';
    opts = opts || {};
    const box = $('#toasts');
    const icons = { success: 'check-circle', error: 'alert', warn: 'alert', info: 'info' };
    const el = h('div', { class: 'toast toast-' + type, role: type === 'error' ? 'alert' : 'status' },
      ic(icons[type] || 'info'),
      h('span', { class: 'toast-msg' }, msg),
      opts.action ? h('button', { type: 'button', class: 'toast-action', onclick: () => { el.remove(); opts.fn && opts.fn(); } }, opts.action) : null,
      opts.href ? h('a', { class: 'toast-action', href: opts.href, target: '_blank', rel: 'noopener' }, opts.linkText || 'Open') : null,
      h('button', { type: 'button', class: 'toast-close', 'aria-label': 'Dismiss', onclick: () => el.remove() }, ic('x')));
    box.append(el);
    while (box.children.length > 4) box.firstElementChild.remove();
    const ms = opts.duration || 5000;
    setTimeout(() => el.classList.add('leaving'), ms);
    setTimeout(() => el.remove(), ms + 400);
  }

  function setStatus(state) {
    const el = $('#status');
    if (!el) return;
    const map = {
      saving: ['is-saving', 'refresh', 'Saving draft…'],
      dirty: ['is-dirty', 'edit', 'Unpublished changes'],
      clean: ['is-clean', 'check-circle', 'Up to date']
    };
    const m = map[state];
    el.className = 'status ' + m[0];
    el.replaceChildren(ic(m[1]), h('span', null, m[2]));
  }

  function updateStatus() {
    const dirty = isDirty();
    setStatus(dirty ? 'dirty' : 'clean');
    $('#publish-btn').classList.toggle('has-changes', dirty);
    renderNav();
  }

  const PANELS = [
    { id: 'dashboard', label: 'Dashboard', icon: 'grid', group: 'Content' },
    { id: 'profile', label: 'Profile', icon: 'user', group: 'Content' },
    { id: 'projects', label: 'Projects', icon: 'layers', group: 'Content', count: () => S.data.projects.length },
    { id: 'skills', label: 'Skills', icon: 'zap', group: 'Content', count: () => S.data.skills.reduce((n, c) => n + c.items.length, 0) },
    { id: 'experience', label: 'Experience', icon: 'briefcase', group: 'Content', count: () => S.data.experience.length },
    { id: 'testimonials', label: 'Testimonials', icon: 'message', group: 'Content', count: () => S.data.testimonials.length },
    { id: 'contact', label: 'Contact & social', icon: 'send', group: 'Content' },
    { id: 'appearance', label: 'Appearance', icon: 'sliders', group: 'Site' },
    { id: 'publish', label: 'Publish & backup', icon: 'upload-cloud', group: 'Site' }
  ];

  function renderNav() {
    if (!S.data) return;
    const nav = $('#side-nav');
    let group = null;
    const items = [];
    PANELS.forEach(p => {
      if (p.group !== group) { group = p.group; items.push(h('div', { class: 'side-group' }, group)); }
      const n = p.count ? p.count() : null;
      items.push(h('button', {
        type: 'button',
        class: 'side-item' + (S.panel === p.id ? ' active' : ''),
        'aria-current': S.panel === p.id ? 'page' : null,
        onclick: () => show(p.id)
      }, ic(p.icon), h('span', null, p.label),
        n != null ? h('span', { class: 'side-count' }, String(n)) : null,
        p.id === 'publish' && isDirty() ? h('span', { class: 'side-dot', title: 'Unpublished changes' }) : null));
    });
    nav.replaceChildren.apply(nav, items);
    $('#side-logo').textContent = PF.initials(S.data.profile.name) || '•';
    $('#side-sub').textContent = GH.connected ? (GH.login ? '@' + GH.login : GH.owner) + ' · connected' : 'Not connected to GitHub';
  }

  function show(id) {
    if (!RENDER[id]) id = 'dashboard';
    S.panel = id;
    if (location.hash.slice(1) !== id) history.replaceState(null, '', '#' + id);
    closeSidebar();
    renderNav();
    renderPanel(false);
  }

  function renderPanel(keepScroll) {
    const y = window.scrollY;
    const p = PANELS.find(x => x.id === S.panel);
    $('#panel-title').textContent = p.label;
    document.title = p.label + ' · Portfolio Admin';
    const content = $('#content');
    content.removeAttribute('aria-busy');
    content.replaceChildren(renderNotices(), RENDER[S.panel]());
    window.scrollTo(0, keepScroll ? y : 0);
  }
  const refresh = () => renderPanel(true);

  function openSidebar() {
    $('#sidebar').classList.add('open');
    $('#scrim').hidden = false;
    $('#menu-btn').setAttribute('aria-expanded', 'true');
  }
  function closeSidebar() {
    $('#sidebar').classList.remove('open');
    $('#scrim').hidden = true;
    $('#menu-btn').setAttribute('aria-expanded', 'false');
  }

  function updateThemeButton() {
    const light = document.documentElement.getAttribute('data-theme') === 'light';
    const btn = $('#theme-toggle');
    btn.replaceChildren(ic(light ? 'moon' : 'sun', 'side-ic'), h('span', null, light ? 'Dark mode' : 'Light mode'));
  }

  function bindChrome() {
    $('#menu-btn').addEventListener('click', () => ($('#sidebar').classList.contains('open') ? closeSidebar() : openSidebar()));
    $('#scrim').addEventListener('click', closeSidebar);
    $('#theme-toggle').addEventListener('click', () => { PF.toggleTheme(); updateThemeButton(); });
    $('#preview-btn').addEventListener('click', openPreview);
    $('#publish-btn').addEventListener('click', e => publish(e.currentTarget));
    window.addEventListener('beforeunload', () => { if (saveTimer) saveDraft(); });
    window.addEventListener('hashchange', () => {
      const id = location.hash.slice(1);
      if (id && id !== S.panel && RENDER[id]) show(id);
    });
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveDraft();
        toast('Draft saved in this browser. Click Publish to put it online.', 'success', { duration: 3000 });
      }
      if (e.key === 'Escape') closeSidebar();
    });
    updateThemeButton();
  }

  /* ========================================================= UI pieces */
  function card(opts) {
    const body = Array.prototype.slice.call(arguments, 1);
    const head = (opts.title || opts.desc || opts.actions)
      ? h('header', { class: 'a-card-head' },
          h('div', null, opts.title ? h('h2', null, opts.title) : null, opts.desc ? h('p', null, opts.desc) : null),
          opts.actions || null)
      : null;
    return h('section', { class: 'a-card' + (opts.cls ? ' ' + opts.cls : '') }, head, body);
  }

  function iconBtn(name, label, fn, cls, disabled) {
    return h('button', {
      type: 'button', class: 'icon-btn sm' + (cls ? ' ' + cls : ''), title: label, 'aria-label': label, disabled: !!disabled,
      onclick: e => { e.stopPropagation(); fn(); }
    }, ic(name));
  }

  function callout(type, title, text, extra) {
    return h('div', { class: 'callout callout-' + type },
      ic(type === 'success' ? 'check-circle' : (type === 'error' || type === 'warn') ? 'alert' : 'info'),
      h('div', null, title ? h('strong', null, title) : null, text ? h('p', null, text) : null, extra || null));
  }

  function renderNotices() {
    const wrap = h('div', { class: 'notices' });
    S.notices.forEach(n => {
      const extra = [
        n.list ? h('ul', null, n.list.map(x => h('li', null, x))) : null,
        n.actions ? h('div', { class: 'btn-row' }, n.actions.map(a => h('button', { type: 'button', class: 'btn btn-sm ' + (a.primary ? 'btn-primary' : 'btn-ghost'), onclick: a.fn }, a.label))) : null
      ];
      const c = callout(n.type, n.title, n.text, extra);
      c.append(h('button', {
        type: 'button', class: 'icon-btn sm callout-close', 'aria-label': 'Dismiss',
        onclick: () => { S.notices = S.notices.filter(x => x !== n); c.remove(); }
      }, ic('x')));
      wrap.append(c);
    });
    return wrap;
  }
  function notice(n) {
    S.notices = S.notices.filter(x => x.id !== n.id);
    S.notices.push(n);
  }
  function dropNotice(id) { S.notices = S.notices.filter(x => x.id !== id); }

  function timeAgo(ts) {
    const s = Math.round((Date.now() - ts) / 1000);
    if (s < 45) return 'just now';
    const m = Math.round(s / 60);
    if (m < 60) return m + ' min ago';
    const hr = Math.round(m / 60);
    if (hr < 24) return hr + (hr === 1 ? ' hour ago' : ' hours ago');
    const d = Math.round(hr / 24);
    if (d < 30) return d + (d === 1 ? ' day ago' : ' days ago');
    return new Date(ts).toLocaleDateString();
  }

  /* ============================================================ Fields */
  function fields(obj, defs, ctx) {
    ctx = ctx || {};
    return h('div', { class: 'fields' }, defs.filter(d => !d.showIf || d.showIf(obj)).map(d => field(obj, d, ctx)));
  }

  function field(obj, d, ctx) {
    ctx = ctx || {};
    const id = 'f' + (++fieldSeq);
    const val = obj[d.key];
    const set = v => {
      obj[d.key] = v;
      if (!ctx.noDraft) changed();
      if (ctx.onChange) ctx.onChange(d.key, v);
      if (d.onSet) d.onSet(v, obj);
      if (d.refresh) refresh();
    };
    let control;

    switch (d.type) {
      case 'checkbox':
        return h('label', { class: 'switch-field' + (d.wide ? ' wide' : '') },
          h('input', { type: 'checkbox', checked: !!val, onchange: e => set(e.target.checked) }),
          h('span', { class: 'switch', 'aria-hidden': 'true' }),
          h('span', { class: 'switch-text' }, h('span', null, d.label), d.hint ? h('small', null, d.hint) : null));

      case 'list':
        if (!Array.isArray(obj[d.key])) obj[d.key] = [];
        return h('div', { class: 'field wide' },
          d.label ? h('div', { class: 'field-label' }, d.label) : null,
          listEditor(Object.assign({}, d.list, { items: obj[d.key], onStructure: () => ctx.onChange && ctx.onChange(d.key) })),
          d.hint ? h('small', { class: 'hint' }, d.hint) : null);

      case 'textarea':
      case 'markdown':
        control = h('textarea', { id: id, rows: d.rows || 3, placeholder: d.placeholder || '', value: val || '', oninput: e => set(e.target.value) });
        break;

      case 'select':
        control = h('select', { id: id, value: val == null ? '' : String(val), 'aria-label': ctx.inline ? d.label : null, onchange: e => set(e.target.value) },
          d.options.map(o => h('option', { value: o.value }, o.label)));
        break;

      case 'number':
        control = h('input', {
          id: id, type: 'number', min: d.min, max: d.max, step: d.step, value: val == null ? '' : String(val),
          oninput: e => set(e.target.value === '' ? '' : Number(e.target.value))
        });
        break;

      case 'range': {
        const label = n => (!n && d.zeroLabel) ? d.zeroLabel : n + (d.unit || '');
        const out = h('output', { class: 'range-out', for: id }, label(val || 0));
        control = h('div', { class: 'range' },
          h('input', {
            id: id, type: 'range', min: d.min || 0, max: d.max || 100, step: d.step || 1, value: String(val || 0),
            'aria-label': d.label,
            oninput: e => { const n = Number(e.target.value); out.textContent = label(n); set(n); }
          }), out);
        break;
      }

      case 'tags':
        control = h('input', {
          id: id, type: 'text', value: (val || []).join(', '), placeholder: d.placeholder || '', autocomplete: 'off',
          oninput: e => set(e.target.value.split(',').map(s => s.trim()).filter(Boolean))
        });
        break;

      case 'color':
        control = colorField(obj, d, set);
        break;

      case 'image':
      case 'file':
        control = mediaField(obj, d, set);
        break;

      case 'images':
        control = galleryField(obj, d);
        break;

      case 'slug':
        control = h('input', {
          id: id, type: 'text', value: val || '', placeholder: d.placeholder || '', autocomplete: 'off', spellcheck: 'false',
          onchange: e => { const v = PF.slugify(e.target.value) || PF.uid('item'); e.target.value = v; set(v); }
        });
        break;

      default: {
        const isUrl = d.type === 'url';
        const listId = d.datalist && d.datalist.length ? id + '-list' : null;
        control = h('input', {
          id: id,
          type: isUrl ? 'text' : (d.type || 'text'),
          inputmode: isUrl ? 'url' : null,
          value: val == null ? '' : String(val),
          placeholder: d.placeholder || '',
          list: listId,
          autocomplete: 'off',
          spellcheck: isUrl || d.type === 'email' || d.type === 'password' ? 'false' : null,
          'aria-label': ctx.inline ? d.label : null,
          oninput: e => set(d.type === 'password' ? e.target.value.trim() : e.target.value)
        });
        if (listId) control = h('div', null, control, h('datalist', { id: listId }, d.datalist.map(v => h('option', { value: v }))));
      }
    }

    return h('div', { class: 'field' + (d.wide ? ' wide' : '') + (d.grow ? ' grow' : '') },
      d.label && !ctx.inline ? h('label', { class: 'field-label', for: id }, d.label, d.required ? h('span', { class: 'req', title: 'Required' }, ' *') : null) : null,
      control,
      d.hint && !ctx.inline ? h('small', { class: 'hint' }, d.hint) : null);
  }

  function colorField(obj, d, set) {
    const cur = /^#[0-9a-f]{6}$/i.test(obj[d.key] || '') ? obj[d.key] : '#6d4aff';
    const picker = h('input', { type: 'color', value: cur, 'aria-label': 'Pick a color', oninput: e => apply(e.target.value) });
    const text = h('input', {
      type: 'text', class: 'mono', value: cur, maxlength: '7', 'aria-label': 'Hex color', spellcheck: 'false',
      oninput: e => { if (/^#[0-9a-f]{6}$/i.test(e.target.value)) apply(e.target.value, true); }
    });
    const swatches = ACCENTS.map(c => h('button', {
      type: 'button', class: 'swatch' + (c === cur.toLowerCase() ? ' active' : ''), style: '--c:' + c, title: c, 'aria-label': 'Use color ' + c,
      onclick: () => apply(c)
    }));
    function apply(v, fromText) {
      v = v.toLowerCase();
      set(v);
      picker.value = v;
      if (!fromText) text.value = v;
      swatches.forEach(s => s.classList.toggle('active', s.title === v));
      PF.applyAccent(v);
    }
    return h('div', { class: 'color-field' }, h('div', { class: 'color-inputs' }, picker, text), h('div', { class: 'swatches' }, swatches));
  }

  function mediaField(obj, d, set) {
    const isImg = d.type === 'image';
    const thumb = isImg ? h('div', { class: 'media-thumb' }) : null;
    const drawThumb = () => {
      if (!thumb) return;
      const v = obj[d.key];
      thumb.replaceChildren(v
        ? h('img', { src: previewSrc(v), alt: '', onerror: e => e.target.replaceWith(h('span', { class: 'media-note' }, 'Preview not available yet')) })
        : ic('image'));
    };
    const input = h('input', {
      type: 'text', inputmode: 'url', spellcheck: 'false', autocomplete: 'off', value: obj[d.key] || '',
      placeholder: d.placeholder || (isImg ? 'https://… or upload an image' : 'https://… or upload a file'),
      oninput: e => { set(e.target.value.trim()); drawThumb(); }
    });
    const file = h('input', {
      type: 'file', accept: d.accept || (isImg ? 'image/*' : ''), hidden: true,
      onchange: async e => {
        const f = e.target.files[0];
        e.target.value = '';
        if (!f) return;
        const path = await uploadFile(f, upBtn);
        if (path) { input.value = path; set(path); drawThumb(); }
      }
    });
    const upBtn = h('button', { type: 'button', class: 'btn btn-sm btn-ghost', onclick: () => file.click() }, ic('upload'), 'Upload');
    const clear = h('button', { type: 'button', class: 'btn btn-sm btn-ghost', title: 'Remove', onclick: () => { input.value = ''; set(''); drawThumb(); } }, ic('x'), 'Clear');
    drawThumb();
    return h('div', { class: 'media' + (isImg ? '' : ' media-file') }, thumb,
      h('div', { class: 'media-main' }, input, h('div', { class: 'media-actions' }, upBtn, clear, file)));
  }

  function galleryField(obj, d) {
    if (!Array.isArray(obj[d.key])) obj[d.key] = [];
    const arr = obj[d.key];
    const wrap = h('div', { class: 'gallery-edit' });
    const file = h('input', {
      type: 'file', accept: 'image/*', multiple: true, hidden: true,
      onchange: async e => {
        const files = Array.prototype.slice.call(e.target.files);
        e.target.value = '';
        for (const f of files) {
          const p = await uploadFile(f, upBtn);
          if (!p) break;
          arr.push(p); changed(); draw();
        }
      }
    });
    const upBtn = h('button', { type: 'button', class: 'btn btn-sm btn-ghost', onclick: () => file.click() }, ic('upload'), 'Upload images');
    const urlBtn = h('button', {
      type: 'button', class: 'btn btn-sm btn-ghost',
      onclick: () => {
        const u = window.prompt('Image URL (https://…)');
        if (u && u.trim()) { arr.push(u.trim()); changed(); draw(); }
      }
    }, ic('link'), 'Add by URL');
    function draw() {
      wrap.replaceChildren(
        arr.length ? h('div', { class: 'g-grid' }, arr.map((src, i) => h('div', { class: 'g-item' },
          h('img', { src: previewSrc(src), alt: '', loading: 'lazy' }),
          h('div', { class: 'g-tools' },
            iconBtn('arrow-up', 'Move earlier', () => { if (i > 0) { arr.splice(i - 1, 0, arr.splice(i, 1)[0]); changed(); draw(); } }, 'xs', i === 0),
            iconBtn('trash', 'Remove image', () => { arr.splice(i, 1); changed(); draw(); }, 'xs danger'))))) : h('p', { class: 'muted small' }, 'No gallery images yet.'),
        h('div', { class: 'btn-row' }, upBtn, urlBtn, file));
    }
    draw();
    return wrap;
  }

  /* ======================================================== List editor */
  let drag = null; // { arr, from }

  function listEditor(cfg) {
    const arr = cfg.items;
    const wrap = h('div', { class: 'list' + (cfg.inline ? ' list-inline' : '') });
    const getFields = it => (typeof cfg.fields === 'function' ? cfg.fields(it) : cfg.fields);
    let filter = '';

    const notify = () => { changed(); if (cfg.onStructure) cfg.onStructure(); };
    const searchBox = cfg.searchable
      ? h('label', { class: 'list-search' }, ic('search'), h('input', {
          type: 'search', placeholder: 'Filter ' + (cfg.noun || 'item') + 's…', 'aria-label': 'Filter',
          oninput: e => { filter = e.target.value.trim().toLowerCase(); applyFilter(); }
        }))
      : null;

    function applyFilter() {
      if (!cfg.searchable) return;
      Array.prototype.forEach.call(wrap.children, el => {
        if (!el.classList.contains('li')) return;
        const it = arr[+el.getAttribute('data-index')];
        const text = ((cfg.title ? cfg.title(it) : '') + ' ' + (cfg.subtitle ? cfg.subtitle(it) : '')).toLowerCase();
        el.hidden = !!filter && text.indexOf(filter) < 0;
      });
    }

    function draw() {
      const add = cfg.canAdd === false ? null : h('button', { type: 'button', class: 'btn btn-dashed', onclick: addItem }, ic('plus'), cfg.addLabel || 'Add');
      const items = arr.map((it, i) => (cfg.inline ? rowEl(it, i) : itemEl(it, i)));
      const kids = [];
      if (searchBox && arr.length > 4) kids.push(searchBox);
      if (add && cfg.addTo === 'start') kids.push(add);
      if (items.length) kids.push.apply(kids, items);
      else kids.push(h('div', { class: 'list-empty' }, cfg.empty || 'Nothing here yet.'));
      if (add && cfg.addTo !== 'start') kids.push(add);
      wrap.replaceChildren.apply(wrap, kids);
      applyFilter();
    }

    function addItem() {
      const it = cfg.newItem();
      const atStart = cfg.addTo === 'start';
      if (atStart) arr.unshift(it); else arr.push(it);
      if (!cfg.inline) S.open.add(it);
      notify();
      draw();
      const el = wrap.querySelector('[data-index="' + (atStart ? 0 : arr.length - 1) + '"]');
      if (el) {
        const inp = el.querySelector('input:not([type=checkbox]):not([type=file]):not([type=range]), textarea');
        if (inp) inp.focus({ preventScroll: true });
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }

    function moveTo(from, to) {
      if (to < 0 || to >= arr.length || from === to) return;
      arr.splice(to, 0, arr.splice(from, 1)[0]);
      notify();
      draw();
    }

    function duplicate(i) {
      const copy = JSON.parse(JSON.stringify(arr[i]));
      if ('id' in copy) copy.id = PF.uid(PF.slugify(copy.title) || 'item');
      ['title', 'category', 'name'].some(k => {
        if (typeof copy[k] === 'string' && copy[k]) { copy[k] += ' (copy)'; return true; }
        return false;
      });
      arr.splice(i + 1, 0, copy);
      if (!cfg.inline) S.open.add(copy);
      notify();
      draw();
    }

    function remove(i) {
      const it = arr.splice(i, 1)[0];
      notify();
      draw();
      const name = (cfg.title && cfg.title(it)) || cfg.noun || 'item';
      toast('Deleted “' + name + '”', 'info', {
        action: 'Undo', duration: 7000,
        fn: () => { arr.splice(Math.min(i, arr.length), 0, it); notify(); refresh(); }
      });
    }

    function dnd(el, i, handle) {
      handle.addEventListener('pointerdown', () => { el.draggable = true; });
      handle.addEventListener('pointerup', () => { el.draggable = false; });
      el.addEventListener('dragstart', e => {
        if (!el.draggable) return;
        e.stopPropagation();
        drag = { arr: arr, from: i };
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', String(i)); } catch (x) { /* ignore */ }
        requestAnimationFrame(() => el.classList.add('dragging'));
      });
      el.addEventListener('dragend', e => {
        e.stopPropagation();
        el.draggable = false;
        el.classList.remove('dragging');
        drag = null;
        wrap.querySelectorAll('.drop-before, .drop-after').forEach(x => x.classList.remove('drop-before', 'drop-after'));
      });
      el.addEventListener('dragover', e => {
        if (!drag || drag.arr !== arr) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'move';
        const r = el.getBoundingClientRect();
        const after = e.clientY > r.top + r.height / 2;
        el.classList.toggle('drop-before', !after);
        el.classList.toggle('drop-after', after);
      });
      el.addEventListener('dragleave', e => {
        if (!el.contains(e.relatedTarget)) el.classList.remove('drop-before', 'drop-after');
      });
      el.addEventListener('drop', e => {
        if (!drag || drag.arr !== arr) return;
        e.preventDefault();
        e.stopPropagation();
        const after = el.classList.contains('drop-after');
        el.classList.remove('drop-before', 'drop-after');
        const from = drag.from;
        let to = i + (after ? 1 : 0);
        if (from < to) to--;
        drag = null;
        moveTo(from, to);
      });
    }

    function itemEl(it, i) {
      const open = S.open.has(it);
      const hidden = cfg.visibleKey && it[cfg.visibleKey] === false;
      const featured = cfg.featuredKey && it[cfg.featuredKey];
      const titleText = () => (cfg.title && cfg.title(it)) || cfg.untitled || 'Untitled';
      const titleEl = h('span', { class: 'li-title' }, titleText());
      const subEl = h('span', { class: 'li-sub' }, cfg.subtitle ? cfg.subtitle(it) : '');
      const thumbEl = cfg.thumb ? h('span', { class: 'li-thumb' }) : null;
      const drawThumb = () => {
        if (!thumbEl) return;
        const t = cfg.thumb(it);
        thumbEl.replaceChildren(t.src
          ? h('img', { src: previewSrc(t.src), alt: '' })
          : h('span', { class: 'li-thumb-gen', style: PF.coverVars(t.seed || '') }, PF.initials(t.seed || '') || '•'));
      };
      drawThumb();
      const updateHead = () => { titleEl.textContent = titleText(); subEl.textContent = cfg.subtitle ? cfg.subtitle(it) : ''; drawThumb(); };

      let el;
      const redraw = () => { const n = itemEl(it, i); el.replaceWith(n); applyFilter(); };
      const toggle = () => { if (S.open.has(it)) S.open.delete(it); else S.open.add(it); redraw(); };
      const handle = h('span', { class: 'li-handle', title: 'Drag to reorder' }, ic('grip'));

      const actions = h('div', { class: 'li-actions' },
        cfg.featuredKey ? iconBtn('star', featured ? 'Featured — click to unfeature' : 'Mark as featured',
          () => { it[cfg.featuredKey] = !it[cfg.featuredKey]; notify(); redraw(); }, featured ? 'is-on' : '') : null,
        cfg.visibleKey ? iconBtn(hidden ? 'eye-off' : 'eye', hidden ? 'Hidden — click to show on site' : 'Visible — click to hide from site',
          () => { it[cfg.visibleKey] = it[cfg.visibleKey] === false; notify(); redraw(); }, hidden ? 'is-off' : '') : null,
        iconBtn('arrow-up', 'Move up', () => moveTo(i, i - 1), 'hide-xs', i === 0),
        iconBtn('arrow-down', 'Move down', () => moveTo(i, i + 1), 'hide-xs', i === arr.length - 1),
        cfg.canAdd === false ? null : iconBtn('copy', 'Duplicate', () => duplicate(i), 'hide-xs'),
        cfg.canRemove === false ? null : iconBtn('trash', 'Delete', () => remove(i), 'danger'));

      const head = h('div', { class: 'li-head' }, handle, thumbEl,
        h('button', { type: 'button', class: 'li-main', 'aria-expanded': String(open), onclick: toggle },
          h('span', { class: 'li-text' }, titleEl, subEl),
          hidden ? h('span', { class: 'tag tag-muted' }, 'Hidden') : null,
          featured ? h('span', { class: 'tag tag-accent' }, 'Featured') : null,
          ic('chevron-down', 'li-chev')),
        actions);

      el = h('div', { class: 'li' + (open ? ' open' : '') + (hidden ? ' is-hidden' : ''), 'data-index': String(i) }, head,
        open ? h('div', { class: 'li-body' }, fields(it, getFields(it), { onChange: updateHead })) : null);
      dnd(el, i, handle);
      return el;
    }

    function rowEl(it, i) {
      const handle = h('span', { class: 'li-handle', title: 'Drag to reorder' }, ic('grip'));
      const el = h('div', { class: 'li li-row', 'data-index': String(i) }, handle,
        h('div', { class: 'li-fields' }, getFields(it).map(d => field(it, d, { inline: true }))),
        h('div', { class: 'li-actions' },
          iconBtn('arrow-up', 'Move up', () => moveTo(i, i - 1), 'hide-xs', i === 0),
          iconBtn('arrow-down', 'Move down', () => moveTo(i, i + 1), 'hide-xs', i === arr.length - 1),
          cfg.canRemove === false ? null : iconBtn('trash', 'Delete', () => remove(i), 'danger')));
      dnd(el, i, handle);
      return el;
    }

    draw();
    return wrap;
  }

  /* ============================================================ Panels */
  function kpi(icon, label, value, sub, go) {
    return h('button', { type: 'button', class: 'kpi', onclick: () => show(go) },
      h('span', { class: 'kpi-ic' }, ic(icon)),
      h('span', { class: 'kpi-label' }, label),
      h('span', { class: 'kpi-value' }, String(value)),
      h('span', { class: 'kpi-sub' }, sub));
  }

  function quick(icon, title, sub, fn) {
    return h('button', { type: 'button', class: 'quick-item', onclick: fn },
      h('span', { class: 'quick-ic' }, ic(icon)),
      h('span', null, h('strong', null, title), h('small', null, sub)));
  }

  function newProject() {
    return {
      id: PF.uid('project'), title: '', summary: '', description: '', image: '', gallery: [], tags: [],
      category: '', role: '', date: new Date().toISOString().slice(0, 7), liveUrl: '', repoUrl: '',
      featured: false, visible: true, status: 'completed'
    };
  }

  function addProject() {
    const p = newProject();
    S.data.projects.unshift(p);
    S.open.add(p);
    changed();
    show('projects');
    const first = document.querySelector('.list .li[data-index="0"] input[type="text"]');
    if (first) first.focus();
  }

  function startFresh() {
    if (!window.confirm('Remove all sample projects, experience, testimonials and stats?\n\nYour profile, skills and settings stay. Nothing goes live until you publish.')) return;
    const d = S.data;
    d.projects = [];
    d.experience = [];
    d.testimonials = [];
    d.profile.stats = [];
    d.meta.sample = false;
    changed();
    refresh();
    toast('Sample content cleared. Now add your own projects!', 'success', { action: 'Add project', fn: addProject });
  }

  function renderDashboard() {
    const d = S.data;
    const vis = d.projects.filter(p => p.visible).length;
    const feat = d.projects.filter(p => p.featured).length;
    const skillsN = d.skills.reduce((n, c) => n + c.items.length, 0);
    const dirty = isDirty();
    const pubAt = +lsGet(K.publishedAt) || 0;
    const steps = [
      { done: !!(d.profile.name && d.profile.role && d.profile.bio && d.profile.avatar), label: 'Add your name, role, bio and photo', go: 'profile' },
      { done: !d.meta.sample, label: 'Replace the sample projects with your own', go: 'projects' },
      { done: d.socials.some(s => s.url) && !!d.profile.email && d.profile.email !== 'hello@example.com', label: 'Set your email and social links', go: 'contact' },
      { done: GH.connected, label: 'Connect your GitHub account', go: 'publish' },
      { done: !dirty && pubAt > 0, label: 'Publish your changes', go: 'publish' }
    ];
    const doneCount = steps.filter(s => s.done).length;

    return h('div', { class: 'stack' },
      d.meta.sample ? callout('accent', 'You’re looking at sample content',
        'The projects, experience and stats are examples so you can see how everything looks. Edit them, or clear them and start fresh.',
        h('div', { class: 'btn-row' },
          h('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: startFresh }, ic('refresh'), 'Clear sample content'),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { d.meta.sample = false; changed(); refresh(); } }, 'Keep it, I’ll edit it'))) : null,

      h('div', { class: 'kpis' },
        kpi('layers', 'Projects', d.projects.length, vis + ' visible · ' + feat + ' featured', 'projects'),
        kpi('zap', 'Skills', skillsN, d.skills.length + ' categories', 'skills'),
        kpi('briefcase', 'Experience', d.experience.length, 'timeline entries', 'experience'),
        kpi(dirty ? 'edit' : 'check-circle', 'Status', dirty ? 'Draft' : 'Live', dirty ? 'Unpublished changes' : (pubAt ? 'Published ' + timeAgo(pubAt) : 'Matches your live site'), 'publish')),

      h('div', { class: 'grid-2' },
        card({ title: 'Quick actions' }, h('div', { class: 'quick' },
          quick('plus', 'Add a project', 'Create a new project card', addProject),
          quick('user', 'Edit profile', 'Name, photo, bio and stats', () => show('profile')),
          quick('eye', 'Preview', 'See your draft live', openPreview),
          quick('upload-cloud', 'Publish', 'Put your changes online', () => publish()))),
        card({ title: 'Getting started', desc: doneCount + ' of ' + steps.length + ' done' },
          h('div', { class: 'progress' }, h('span', { style: 'width:' + Math.round(doneCount / steps.length * 100) + '%' })),
          h('ol', { class: 'checklist' }, steps.map(s => h('li', { class: s.done ? 'done' : '' },
            h('button', { type: 'button', onclick: () => show(s.go) }, ic(s.done ? 'check-circle' : 'circle'), h('span', null, s.label), ic('arrow-right', 'go'))))))),

      card({ title: 'How it works' }, h('div', { class: 'how' },
        h('div', null, h('span', { class: 'how-n' }, '1'), h('strong', null, 'Edit'), h('p', null, 'Change anything in the menu on the left. Every change is saved as a draft in this browser automatically.')),
        h('div', null, h('span', { class: 'how-n' }, '2'), h('strong', null, 'Preview'), h('p', null, 'Open the preview to see your draft exactly as visitors will. It updates live while you type.')),
        h('div', null, h('span', { class: 'how-n' }, '3'), h('strong', null, 'Publish'), h('p', null, 'One click saves your content to GitHub. Your live site updates in about a minute.')))));
  }

  function renderProfile() {
    const p = S.data.profile;
    return h('div', { class: 'stack' },
      card({ title: 'Basics', desc: 'Shown in the big intro at the top of your site.' }, fields(p, [
        { key: 'name', label: 'Your name', required: true, placeholder: 'Jane Doe' },
        { key: 'role', label: 'Role / title', placeholder: 'Full-Stack Developer' },
        { key: 'tagline', label: 'Tagline', type: 'textarea', rows: 2, wide: true, placeholder: 'One sentence about what you do and who you help.' },
        { key: 'avatar', label: 'Photo', type: 'image', wide: true, hint: 'A square photo works best (at least 600×600). Leave empty to show your initials.' },
        { key: 'location', label: 'Location', placeholder: 'City, Country' },
        { key: 'resume', label: 'Résumé / CV', type: 'file', accept: '.pdf,application/pdf', placeholder: 'https://… or upload a PDF', hint: 'Adds a “Résumé” button to the menu.' },
        { key: 'available', label: 'Show “available for work” badge', type: 'checkbox', refresh: true, wide: true },
        { key: 'availabilityText', label: 'Badge text', placeholder: 'Available for new projects', showIf: o => o.available, wide: true }
      ], { onChange: k => { if (k === 'name') renderNav(); } })),
      card({ title: 'About me', desc: 'Your story, shown in the About section.' },
        fields(p, [{ key: 'bio', label: 'Bio', type: 'markdown', rows: 9, wide: true, hint: MD_HINT }])),
      card({ title: 'Highlight stats', desc: 'Short numbers next to your bio, e.g. “5+ Years of experience”.' },
        listEditor({
          items: p.stats, inline: true, addLabel: 'Add stat', noun: 'stat', empty: 'No stats yet.',
          title: s => (s.value + ' ' + s.label).trim(),
          newItem: () => ({ value: '', label: '' }),
          fields: [
            { key: 'value', label: 'Value', placeholder: '5+' },
            { key: 'label', label: 'Label', placeholder: 'Years of experience', grow: true }
          ]
        })));
  }

  const STATUS_OPTIONS = Object.keys(PF.STATUSES).map(k => ({ value: k, label: PF.STATUSES[k] }));

  function renderProjects() {
    const projects = S.data.projects;
    const cats = Array.from(new Set(projects.map(p => p.category).filter(Boolean)));
    return h('div', { class: 'stack' },
      card({
        title: 'Projects',
        desc: 'Add, edit, reorder, feature or hide projects. Featured projects appear first on your site. Drag the handle or use the arrows to reorder.',
        actions: h('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: addProject }, ic('plus'), 'New project')
      }, listEditor({
        items: projects, noun: 'project', searchable: true, addLabel: 'Add project', addTo: 'end',
        empty: 'No projects yet. Click “New project” to add your first one.',
        untitled: 'Untitled project',
        visibleKey: 'visible', featuredKey: 'featured',
        title: p => p.title,
        subtitle: p => [p.category, p.status !== 'completed' ? PF.STATUSES[p.status] : '', PF.formatMonth(p.date)].filter(Boolean).join(' · '),
        thumb: p => ({ src: p.image, seed: p.title || '?' }),
        newItem: newProject,
        fields: [
          { key: 'title', label: 'Title', required: true, placeholder: 'My awesome project' },
          { key: 'category', label: 'Category', placeholder: 'Web App', datalist: cats, hint: 'Used for the filter buttons on your site.' },
          { key: 'summary', label: 'Short summary', type: 'textarea', rows: 2, wide: true, placeholder: 'One or two sentences shown on the project card.' },
          { key: 'image', label: 'Cover image', type: 'image', wide: true, hint: 'Landscape works best (about 1600×1000). Leave empty for an auto-generated cover.' },
          { key: 'description', label: 'Full description', type: 'markdown', rows: 8, wide: true, hint: 'Shown when someone opens the project. ' + MD_HINT },
          { key: 'tags', label: 'Technologies / tags', type: 'tags', wide: true, placeholder: 'React, Node.js, PostgreSQL', hint: 'Separate with commas. Visitors can search by these.' },
          { key: 'role', label: 'Your role', placeholder: 'Solo developer' },
          { key: 'date', label: 'Date', type: 'month', placeholder: 'YYYY-MM' },
          { key: 'status', label: 'Status', type: 'select', options: STATUS_OPTIONS },
          { key: 'id', label: 'Link ID', type: 'slug', placeholder: 'my-project', hint: 'Shareable link: yoursite/#project/<id>' },
          { key: 'liveUrl', label: 'Live demo URL', type: 'url', placeholder: 'https://…' },
          { key: 'repoUrl', label: 'Source code URL', type: 'url', placeholder: 'https://github.com/…' },
          { key: 'gallery', label: 'Gallery', type: 'images', wide: true, hint: 'Extra screenshots shown in the project details.' }
        ]
      })));
  }

  function renderSkills() {
    return h('div', { class: 'stack' },
      card({ title: 'Skill categories', desc: 'Group your skills, e.g. Frontend, Backend, Tools. Give a skill a level (5–100) to show a progress bar, or leave it at “Tag” to show a simple tag.' },
        listEditor({
          items: S.data.skills, noun: 'category', addLabel: 'Add category', empty: 'No skill categories yet.',
          title: c => c.category,
          untitled: 'Unnamed category',
          subtitle: c => c.items.length + (c.items.length === 1 ? ' skill' : ' skills'),
          newItem: () => ({ category: '', items: [{ name: '', level: 0 }] }),
          fields: [
            { key: 'category', label: 'Category name', placeholder: 'Frontend', wide: true },
            {
              key: 'items', label: 'Skills', type: 'list', list: {
                inline: true, noun: 'skill', addLabel: 'Add skill', empty: 'No skills in this category yet.',
                title: s => s.name,
                newItem: () => ({ name: '', level: 0 }),
                fields: [
                  { key: 'name', label: 'Skill', placeholder: 'e.g. React', grow: true },
                  { key: 'level', label: 'Level', type: 'range', min: 0, max: 100, step: 5, unit: '%', zeroLabel: 'Tag' }
                ]
              }
            }
          ]
        })),
      card({ title: 'Display' }, fields(S.data.settings, [
        { key: 'showSkillLevels', label: 'Show skill levels as progress bars', type: 'checkbox', wide: true, hint: 'Turn off to show every skill as a simple tag.' }
      ])));
  }

  function renderExperience() {
    return h('div', { class: 'stack' },
      card({ title: 'Experience & education', desc: 'Your timeline: jobs, education, volunteering. Shown in the order below (newest first is common).' },
        listEditor({
          items: S.data.experience, noun: 'entry', addLabel: 'Add entry', addTo: 'end', visibleKey: 'visible',
          empty: 'No entries yet.',
          untitled: 'Untitled entry',
          title: e => [e.title, e.org].filter(Boolean).join(' · '),
          subtitle: e => [e.type === 'education' ? 'Education' : e.type === 'work' ? 'Work' : 'Other', [PF.formatMonth(e.start), e.current ? 'Present' : PF.formatMonth(e.end)].filter(Boolean).join(' – ')].filter(Boolean).join(' · '),
          newItem: () => ({ type: 'work', title: '', org: '', orgUrl: '', location: '', start: '', end: '', current: false, description: '', visible: true }),
          fields: [
            { key: 'type', label: 'Type', type: 'select', options: [{ value: 'work', label: 'Work' }, { value: 'education', label: 'Education' }, { value: 'other', label: 'Other' }] },
            { key: 'title', label: 'Title / degree', required: true, placeholder: 'Frontend Developer' },
            { key: 'org', label: 'Company / school', placeholder: 'Company name' },
            { key: 'orgUrl', label: 'Website', type: 'url', placeholder: 'https://…' },
            { key: 'location', label: 'Location', placeholder: 'Remote' },
            { key: 'start', label: 'Start', type: 'month', placeholder: 'YYYY-MM' },
            { key: 'current', label: 'I’m currently here', type: 'checkbox', refresh: true },
            { key: 'end', label: 'End', type: 'month', placeholder: 'YYYY-MM', showIf: e => !e.current },
            { key: 'description', label: 'Description', type: 'markdown', rows: 4, wide: true, hint: MD_HINT }
          ]
        })));
  }

  function section(id) { return S.data.settings.sections.find(s => s.id === id); }

  function renderTestimonials() {
    return h('div', { class: 'stack' },
      callout('info', 'Only add real quotes', 'Use genuine feedback from clients, managers or colleagues, with their permission.'),
      card({ title: 'Section' }, fields(section('testimonials'), [
        { key: 'visible', label: 'Show the testimonials section on my site', type: 'checkbox', wide: true }
      ])),
      card({ title: 'Testimonials' }, listEditor({
        items: S.data.testimonials, noun: 'testimonial', addLabel: 'Add testimonial', visibleKey: 'visible',
        empty: 'No testimonials yet.',
        title: t => t.name, untitled: 'Unnamed',
        subtitle: t => t.quote ? '“' + t.quote.slice(0, 70) + (t.quote.length > 70 ? '…' : '') + '”' : '',
        newItem: () => ({ quote: '', name: '', role: '', avatar: '', visible: true }),
        fields: [
          { key: 'quote', label: 'Quote', type: 'textarea', rows: 4, wide: true },
          { key: 'name', label: 'Name' },
          { key: 'role', label: 'Role & company', placeholder: 'CTO, Company' },
          { key: 'avatar', label: 'Photo (optional)', type: 'image', wide: true }
        ]
      })));
  }

  function renderContact() {
    const platformOptions = Object.keys(PF.PLATFORMS).map(k => ({ value: k, label: PF.PLATFORMS[k].label }));
    return h('div', { class: 'stack' },
      card({ title: 'Contact details' }, fields(S.data.profile, [
        { key: 'email', label: 'Public email address', type: 'email', placeholder: 'you@example.com', hint: 'Shown in the Contact section with a copy button.', wide: true }
      ])),
      card({ title: 'Contact form', desc: 'GitHub Pages can’t send email by itself. Paste a free form endpoint from a service like Formspree to receive messages in your inbox. Without one, the form opens the visitor’s email app instead.' },
        fields(S.data.settings, [
          { key: 'formEndpoint', label: 'Form endpoint URL (optional)', type: 'url', placeholder: 'https://formspree.io/f/xxxxxxx', wide: true }
        ])),
      card({ title: 'Social links', desc: 'Empty links are hidden. Drag to change the order.' },
        listEditor({
          items: S.data.socials, inline: true, noun: 'link', addLabel: 'Add link', empty: 'No social links yet.',
          title: s => s.label || (PF.PLATFORMS[s.platform] || {}).label,
          newItem: () => ({ platform: 'github', label: '', url: '' }),
          fields: [
            { key: 'platform', label: 'Platform', type: 'select', options: platformOptions },
            { key: 'url', label: 'URL', type: 'url', placeholder: 'https://… (or an email address)', grow: true },
            { key: 'label', label: 'Label (optional)', placeholder: 'Label (optional)' }
          ]
        })));
  }

  const SECTION_INFO = {
    about: 'Bio, stats and quick facts',
    projects: 'Your project cards with filters and search',
    skills: 'Skill categories with levels or tags',
    experience: 'Work and education timeline',
    testimonials: 'Quotes from people you’ve worked with',
    contact: 'Email, social links and contact form'
  };

  function renderAppearance() {
    const st = S.data.settings;
    return h('div', { class: 'stack' },
      card({ title: 'Brand color', desc: 'Used for buttons, highlights and links across your site.' },
        fields(st, [{ key: 'accent', type: 'color', wide: true }])),
      card({ title: 'Theme' }, fields(st, [
        {
          key: 'defaultTheme', label: 'Default theme for new visitors', type: 'select',
          options: [{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }, { value: 'system', label: 'Follow visitor’s device' }],
          hint: 'Visitors can still switch with the sun/moon button.'
        },
        { key: 'projectsPerPage', label: 'Projects shown before “Show more”', type: 'number', min: 1, max: 60 }
      ])),
      card({ title: 'Homepage sections', desc: 'Reorder, rename or hide sections. Sections with no content are hidden automatically.' },
        listEditor({
          items: st.sections, canAdd: false, canRemove: false, visibleKey: 'visible', noun: 'section',
          title: s => s.label || s.id,
          subtitle: s => SECTION_INFO[s.id] || '',
          fields: [
            { key: 'label', label: 'Menu label', placeholder: 'About' },
            { key: 'title', label: 'Heading', placeholder: 'About me' },
            { key: 'subtitle', label: 'Subheading (optional)', wide: true }
          ]
        })),
      card({ title: 'Search engines & footer' }, fields(S.data.meta, [
        { key: 'siteTitle', label: 'Browser tab title', wide: true, placeholder: 'Your Name — Developer' },
        { key: 'description', label: 'Description for Google and link previews', type: 'textarea', rows: 2, wide: true },
        { key: 'footerText', label: 'Footer text', wide: true }
      ])));
  }

  function renderPublish() {
    const connected = GH.connected;
    const dirty = isDirty();
    const pubAt = +lsGet(K.publishedAt) || 0;
    const form = { owner: GH.owner, repo: GH.repo, branch: GH.branch, token: GH.token, remember: GH.remember };
    const importInput = h('input', {
      type: 'file', accept: '.json,application/json', hidden: true,
      onchange: e => { const f = e.target.files[0]; e.target.value = ''; if (f) importJSON(f); }
    });

    const tokenUrl = 'https://github.com/settings/personal-access-tokens/new';
    return h('div', { class: 'stack' },
      card({ title: 'Publish' },
        h('div', { class: 'publish-state ' + (dirty ? 'dirty' : 'clean') },
          ic(dirty ? 'edit' : 'check-circle'),
          h('div', null,
            h('strong', null, dirty ? 'You have unpublished changes' : 'Everything is published'),
            h('span', null, pubAt ? 'Last published from this browser ' + timeAgo(pubAt) + '.' : 'Not published from this browser yet.'))),
        connected ? fields(S.msg, [
          { key: 'message', label: 'What changed? (optional)', placeholder: 'Update portfolio content', wide: true }
        ], { noDraft: true }) : callout('warn', 'Connect GitHub to publish', 'Fill in the connection details below first. Until then you can still edit, preview and export your content.'),
        h('div', { class: 'btn-row' },
          h('button', { type: 'button', class: 'btn btn-primary', disabled: !connected, onclick: e => publish(e.currentTarget) }, ic('upload-cloud'), 'Publish now'),
          h('button', { type: 'button', class: 'btn btn-ghost', onclick: openPreview }, ic('eye'), 'Preview first'),
          connected ? h('a', { class: 'btn btn-ghost', href: 'https://github.com/' + enc(GH.owner) + '/' + enc(GH.repo) + '/commits/' + enc(GH.branch || ''), target: '_blank', rel: 'noopener' }, ic('github'), 'Change history') : null)),

      card({ title: 'GitHub connection', desc: 'Publishing saves your content directly to your GitHub repository, using a personal access token that is stored only in this browser.' },
        connected ? callout('success', 'Connected' + (GH.login ? ' as @' + GH.login : ''), 'Publishing to ' + GH.owner + '/' + GH.repo + ' on branch “' + (GH.branch || 'default') + '”.') : null,
        fields(form, [
          { key: 'owner', label: 'GitHub username / owner', placeholder: DEFAULT_REPO.owner },
          { key: 'repo', label: 'Repository', placeholder: DEFAULT_REPO.repo },
          { key: 'branch', label: 'Branch', placeholder: 'Default branch', hint: 'The branch GitHub Pages publishes your site from. Leave empty to use the repository’s default branch.' },
          { key: 'token', label: 'Personal access token', type: 'password', placeholder: 'github_pat_…', hint: 'Kept only in this browser and sent only to GitHub.' },
          { key: 'remember', label: 'Remember the token on this device', type: 'checkbox', wide: true, hint: 'If off, you’ll need to paste it again after closing the tab. Only turn on for your own computer.' }
        ], { noDraft: true }),
        h('div', { class: 'btn-row' },
          h('button', { type: 'button', class: 'btn btn-primary', onclick: e => connect(form, e.currentTarget) }, ic('link'), connected ? 'Save & test connection' : 'Connect'),
          connected ? h('button', { type: 'button', class: 'btn btn-ghost', onclick: disconnect }, ic('x'), 'Disconnect') : null),
        h('details', { class: 'help', open: !connected },
          h('summary', null, ic('key'), 'How do I get a token? (takes 2 minutes)'),
          h('ol', null,
            h('li', null, 'Open ', h('a', { href: tokenUrl, target: '_blank', rel: 'noopener' }, 'GitHub → New fine-grained token'), ' (Settings → Developer settings → Personal access tokens → Fine-grained tokens).'),
            h('li', null, 'Give it a name like ', h('code', null, 'Portfolio admin'), ' and pick an expiration date.'),
            h('li', null, 'Under ', h('strong', null, 'Repository access'), ' choose ', h('strong', null, 'Only select repositories'), ' and pick ', h('code', null, GH.repo || DEFAULT_REPO.repo), '.'),
            h('li', null, 'Under ', h('strong', null, 'Permissions → Repository permissions'), ' set ', h('strong', null, 'Contents'), ' to ', h('strong', null, 'Read and write'), '.'),
            h('li', null, 'Click ', h('strong', null, 'Generate token'), ', copy it and paste it above, then click Connect.')),
          h('p', { class: 'muted small' }, 'Security: anyone can open this admin page, but without your token they can’t change anything. The token only works for this one repository and you can revoke it on GitHub at any time.'))),

      card({ title: 'Backup & restore', desc: 'Download your content as a file, restore from a backup, or undo your unpublished changes.' },
        h('div', { class: 'btn-row' },
          h('button', { type: 'button', class: 'btn btn-ghost', onclick: exportJSON }, ic('download'), 'Download backup'),
          h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => importInput.click() }, ic('upload'), 'Import from file'),
          connected ? h('button', { type: 'button', class: 'btn btn-ghost', onclick: e => pullFromGitHub(e.currentTarget) }, ic('refresh'), 'Reload from GitHub') : null,
          h('button', { type: 'button', class: 'btn btn-ghost danger', disabled: !dirty, onclick: discardChanges }, ic('undo'), 'Discard unpublished changes'),
          importInput)));
  }

  const RENDER = {
    dashboard: renderDashboard,
    profile: renderProfile,
    projects: renderProjects,
    skills: renderSkills,
    experience: renderExperience,
    testimonials: renderTestimonials,
    contact: renderContact,
    appearance: renderAppearance,
    publish: renderPublish
  };

  /* =========================================================== Actions */
  function openPreview() {
    saveDraft();
    window.open('./?preview', 'portfolio-preview');
  }

  async function connect(form, btn) {
    const prev = { owner: GH.owner, repo: GH.repo, branch: GH.branch, token: GH.token, remember: GH.remember, login: GH.login };
    GH.owner = String(form.owner || '').trim();
    GH.repo = String(form.repo || '').trim();
    GH.branch = String(form.branch || '').trim();
    GH.token = String(form.token || '').trim();
    GH.remember = !!form.remember;
    if (!GH.owner || !GH.repo || !GH.token) {
      Object.assign(GH, prev);
      toast('Please fill in the owner, repository and token.', 'warn');
      return;
    }
    setBusy(btn, true, 'Connecting…');
    try {
      let login = '';
      try { const u = await GH.api('/user'); login = (u && u.login) || ''; } catch (e) { if (e.status === 401) throw e; }
      const repo = await GH.api(GH.repoPath());
      GH.owner = repo.owner.login;
      GH.repo = repo.name;
      if (!GH.branch) GH.branch = repo.default_branch;
      GH.login = login;
      GH.save();
      const canPush = repo.permissions ? repo.permissions.push !== false : true;
      toast(canPush ? 'Connected to ' + GH.owner + '/' + GH.repo + '. You can publish now.' : 'Connected, but this account can’t push to ' + GH.owner + '/' + GH.repo + '.', canPush ? 'success' : 'warn', { duration: 7000 });
      dropNotice('token');
      document.querySelectorAll('.toast-error, .toast-warn').forEach(t => t.remove());
      setBusy(btn, false);
      renderNav();
      refresh();
    } catch (e) {
      Object.assign(GH, prev);
      setBusy(btn, false);
      toast(e.message, 'error', { duration: 10000 });
    }
  }

  function disconnect() {
    GH.token = '';
    GH.login = '';
    GH.save();
    renderNav();
    refresh();
    toast('Disconnected. The token was removed from this browser.', 'success');
  }

  function validate() {
    const d = S.data;
    const errs = [];
    const bad = u => !!u && !PF.safeUrl(u);
    if (!d.profile.name.trim()) errs.push('Profile: your name is required.');
    d.projects.forEach((p, i) => {
      if (!p.title.trim()) errs.push('Project #' + (i + 1) + ' needs a title.');
      if (bad(p.liveUrl) || bad(p.repoUrl) || bad(p.image)) errs.push('Project “' + (p.title || '#' + (i + 1)) + '” has a link that isn’t a valid web address.');
    });
    d.experience.forEach((e, i) => { if (!e.title.trim()) errs.push('Experience entry #' + (i + 1) + ' needs a title.'); });
    d.socials.forEach(s => { if (s.platform !== 'email' && bad(s.url)) errs.push('Social link “' + s.url + '” isn’t a valid web address.'); });
    // Make project link IDs unique and URL-safe.
    const seen = {};
    d.projects.forEach(p => {
      let id = PF.slugify(p.id) || PF.slugify(p.title) || PF.uid('project');
      while (seen[id]) id += '-' + Math.random().toString(36).slice(2, 5);
      seen[id] = true;
      p.id = id;
    });
    return errs;
  }

  async function publish(btn) {
    if (S.busy || !S.data) return;
    if (!GH.connected) {
      show('publish');
      toast('Connect your GitHub account to publish.', 'warn');
      return;
    }
    const errs = validate();
    if (errs.length) {
      notice({ id: 'errors', type: 'error', title: 'Please fix these before publishing', list: errs });
      refresh();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      toast(errs.length === 1 ? errs[0] : errs.length + ' things need fixing before publishing.', 'error');
      return;
    }
    dropNotice('errors');
    saveDraft();

    const top = $('#publish-btn');
    S.busy = true;
    setBusy(top, true, '');
    if (btn && btn !== top) setBusy(btn, true, 'Publishing…');
    try {
      const mine = canon(S.data);
      const file = await GH.getFile(DATA_PATH);
      if (file && file.text != null) {
        const live = parse(file.text);
        const liveJson = live ? canon(live) : null;
        if (liveJson === mine) {
          S.base = mine;
          markPublished(false);
          toast('Already up to date — nothing new to publish.', 'info');
          return;
        }
        if (liveJson && S.base && liveJson !== S.base &&
            !window.confirm('The content on GitHub was changed somewhere else since you opened the admin.\n\nPublishing will replace it with your version. Continue?')) {
          return;
        }
      }
      const message = (S.msg.message || '').trim() || 'Update portfolio content';
      await GH.putFile(DATA_PATH, textToB64(toJSON(PF.normalize(S.data)) + '\n'), message, file && file.sha);
      S.base = mine;
      S.msg.message = '';
      markPublished(true);
      toast('Published! Your site will update in about a minute.', 'success', { href: siteUrl(), linkText: 'View site', duration: 9000 });
    } catch (e) {
      toast('Publish failed: ' + e.message, 'error', { duration: 12000 });
      if (e.status === 401) notice({ id: 'token', type: 'warn', title: 'Your GitHub token no longer works', text: 'Create a new token and reconnect in Publish & backup.', actions: [{ label: 'Open settings', primary: true, fn: () => show('publish') }] });
    } finally {
      S.busy = false;
      setBusy(top, false);
      if (btn && btn !== top) setBusy(btn, false);
      refresh();
    }
  }

  function markPublished(did) {
    lsSet(K.base, S.base);
    if (did) lsSet(K.publishedAt, String(Date.now()));
    dropNotice('draft');
    dropNotice('conflict');
    updateStatus();
  }

  function exportJSON() {
    saveDraft();
    const blob = new Blob([toJSON(PF.normalize(S.data)) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: 'portfolio-backup-' + new Date().toISOString().slice(0, 10) + '.json' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('Backup downloaded.', 'success');
  }

  function importJSON(file) {
    const r = new FileReader();
    r.onload = () => {
      let d;
      try { d = PF.normalize(JSON.parse(String(r.result))); } catch (e) { toast('That file isn’t valid JSON: ' + e.message, 'error'); return; }
      if (!window.confirm('Replace all current content with the imported file?\n\nNothing goes live until you publish.')) return;
      S.data = d;
      S.open = new WeakSet();
      PF.applyAccent(d.settings.accent);
      saveDraft();
      refresh();
      toast('Imported. Review it, then publish when ready.', 'success');
    };
    r.onerror = () => toast('Could not read that file.', 'error');
    r.readAsText(file);
  }

  async function pullFromGitHub(btn) {
    if (!GH.connected) { toast('Connect GitHub first.', 'warn'); return; }
    if (isDirty() && !window.confirm('Replace your unpublished changes with the version currently on GitHub?')) return;
    setBusy(btn, true, 'Loading…');
    try {
      const f = await GH.getFile(DATA_PATH);
      if (!f || f.text == null) throw new Error(DATA_PATH + ' was not found on GitHub.');
      const d = parse(f.text);
      if (!d) throw new Error('The file on GitHub isn’t valid JSON.');
      S.data = d;
      S.base = canon(d);
      S.open = new WeakSet();
      lsSet(K.base, S.base);
      dropNotice('draft');
      dropNotice('conflict');
      PF.applyAccent(d.settings.accent);
      saveDraft();
      setBusy(btn, false);
      refresh();
      toast('Loaded the latest version from GitHub.', 'success');
    } catch (e) {
      setBusy(btn, false);
      toast(e.message, 'error', { duration: 9000 });
    }
  }

  function discardChanges() {
    if (!isDirty()) { toast('There are no unpublished changes.', 'info'); return; }
    const d = parse(S.base);
    if (!d) { toast('No published version found to go back to.', 'error'); return; }
    if (!window.confirm('Discard all unpublished changes and go back to the published version?')) return;
    S.data = d;
    S.open = new WeakSet();
    dropNotice('draft');
    dropNotice('conflict');
    PF.applyAccent(d.settings.accent);
    saveDraft();
    refresh();
    toast('Unpublished changes discarded.', 'success');
  }

  /* ============================================================== Init */
  async function loadRemote() {
    if (GH.connected) {
      try {
        const f = await GH.getFile(DATA_PATH);
        if (f && f.text != null) {
          const d = parse(f.text);
          if (d) return { data: d, fresh: true };
        }
      } catch (e) {
        if (e.status === 401) {
          notice({ id: 'token', type: 'warn', title: 'Your saved GitHub token no longer works', text: 'It may have expired. Create a new one and reconnect to publish.', actions: [{ label: 'Reconnect', primary: true, fn: () => show('publish') }] });
        }
      }
    }
    const res = await fetch(DATA_PATH + '?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return { data: PF.normalize(await res.json()), fresh: false };
  }

  async function init() {
    hydrateIcons();
    GH.load();
    bindChrome();

    let remote = null;
    let fresh = false;
    let loadErr = null;
    try {
      const r = await loadRemote();
      remote = r.data;
      fresh = r.fresh;
    } catch (e) {
      loadErr = e;
    }

    const baseRaw = lsGet(K.base);
    const pubAt = +lsGet(K.publishedAt) || 0;
    // GitHub Pages can serve the old file for a few minutes after publishing.
    if (remote && !fresh && baseRaw && Date.now() - pubAt < 10 * 60 * 1000 && canon(remote) !== baseRaw) {
      remote = parse(baseRaw) || remote;
    }
    const remoteJson = remote ? canon(remote) : null;
    const draft = parse(lsGet(K.draft));
    const reference = baseRaw != null ? baseRaw : remoteJson;

    if (draft && canon(draft) !== reference) {
      S.data = draft;
      S.base = remoteJson != null ? remoteJson : (baseRaw || '');
      const t = +lsGet(K.draftTime) || 0;
      notice({
        id: 'draft', type: 'info', title: 'Welcome back — your unpublished draft was restored',
        text: (t ? 'Last edited ' + timeAgo(t) + '. ' : '') + 'Publish it when you’re ready, or discard it to start from the live version.',
        actions: [{ label: 'Discard draft', fn: discardChanges }]
      });
      if (remoteJson && baseRaw && remoteJson !== baseRaw) {
        notice({ id: 'conflict', type: 'warn', title: 'Your live content changed since this draft was started', text: 'It was probably edited on GitHub or another device. Publishing this draft will replace those changes.' });
      }
    } else if (remote) {
      S.data = remote;
      S.base = remoteJson;
    } else {
      S.data = draft || PF.normalize({});
      S.base = baseRaw || '';
    }
    if (remoteJson) lsSet(K.base, remoteJson);
    if (loadErr && !remote) {
      notice({
        id: 'load', type: 'error', title: 'Couldn’t load data/portfolio.json',
        text: location.protocol === 'file:'
          ? 'Open this page through a web server (for example run "python3 -m http.server" in the site folder) or on your GitHub Pages site.'
          : 'Error: ' + loadErr.message + '. You can still import a backup file in Publish & backup.'
      });
    }

    PF.applyAccent(S.data.settings.accent);
    saveDraft();
    show(location.hash.slice(1) || 'dashboard');
  }

  init();
})();
