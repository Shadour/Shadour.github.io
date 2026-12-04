/*
 * Shared helpers used by both the public site (site.js) and the admin panel (admin.js).
 * Exposed as window.PF.
 */
(function (global) {
  'use strict';

  /* ---------------------------------------------------------------- Keys */
  const KEYS = {
    draft: 'pf:draft',            // unpublished draft written by the admin panel
    draftTime: 'pf:draft-time',
    base: 'pf:base',              // last known published content
    publishedAt: 'pf:published-at',
    gh: 'pf:github',              // { owner, repo, branch }
    token: 'pf:github-token',
    theme: 'pf:theme',            // visitor's explicit theme choice
    themeDefault: 'pf:theme-default'
  };

  /* --------------------------------------------------------------- Icons */
  // Stroke icons in a 24x24 box (Feather-style).
  const ICONS = {
    github: '<path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"/>',
    linkedin: '<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect x="2" y="9" width="4" height="12"/><circle cx="4" cy="4" r="2"/>',
    twitter: '<path fill="currentColor" stroke="none" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>',
    send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
    instagram: '<rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/>',
    youtube: '<path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z"/><polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02"/>',
    facebook: '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>',
    dribbble: '<circle cx="12" cy="12" r="10"/><path d="M8.56 2.75c4.37 6.03 6.02 9.42 8.03 17.72m2.54-15.38c-3.72 4.35-8.94 5.66-16.88 5.85m19.5 1.9c-3.5-.93-6.63-.82-8.94 0-2.58.92-5.01 2.86-7.44 6.32"/>',
    globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    mail: '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    'external-link': '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
    sun: '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>',
    moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
    menu: '<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
    'arrow-up-right': '<line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/>',
    'arrow-right': '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
    'arrow-up': '<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>',
    'arrow-down': '<line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    edit: '<path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    'upload-cloud': '<polyline points="16 16 12 12 8 16"/><line x1="12" y1="12" x2="12" y2="21"/><path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    'map-pin': '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    briefcase: '<rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    award: '<circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/>',
    'file-text': '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    'check-circle': '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
    circle: '<circle cx="12" cy="12" r="10"/>',
    grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
    'chevron-down': '<polyline points="6 9 12 15 18 9"/>',
    grip: '<circle cx="9" cy="6" r=".6"/><circle cx="15" cy="6" r=".6"/><circle cx="9" cy="12" r=".6"/><circle cx="15" cy="12" r=".6"/><circle cx="9" cy="18" r=".6"/><circle cx="15" cy="18" r=".6"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
    alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
    key: '<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
    undo: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9A9 9 0 0 1 18.36 5.64L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>'
  };

  function icon(name, cls) {
    const body = ICONS[name] || ICONS.link;
    return '<svg class="icon' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
  }

  /* Social platforms: key -> label + icon */
  const PLATFORMS = {
    github: { label: 'GitHub', icon: 'github' },
    linkedin: { label: 'LinkedIn', icon: 'linkedin' },
    twitter: { label: 'X (Twitter)', icon: 'twitter' },
    telegram: { label: 'Telegram', icon: 'send' },
    instagram: { label: 'Instagram', icon: 'instagram' },
    youtube: { label: 'YouTube', icon: 'youtube' },
    facebook: { label: 'Facebook', icon: 'facebook' },
    dribbble: { label: 'Dribbble', icon: 'dribbble' },
    website: { label: 'Website', icon: 'globe' },
    email: { label: 'Email', icon: 'mail' },
    other: { label: 'Link', icon: 'link' }
  };

  const STATUSES = {
    completed: 'Completed',
    'in-progress': 'In progress',
    concept: 'Concept',
    archived: 'Archived'
  };

  /* ------------------------------------------------------------- Strings */
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ESC[c]; });
  }

  // Allow http(s), mailto, tel and relative links; block javascript:, data: and friends.
  function safeUrl(u) {
    u = String(u == null ? '' : u).trim();
    if (!u) return '';
    if (/^(https?:|mailto:|tel:)/i.test(u)) return u;
    if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return '';
    return u;
  }

  function initials(name) {
    return String(name || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(function (w) { return Array.from(w)[0]; })
      .join('')
      .toUpperCase();
  }

  function slugify(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
  }

  function uid(prefix) {
    return (prefix || 'id') + '-' + Math.random().toString(36).slice(2, 8);
  }

  function hue(str) {
    let h = 0;
    for (const ch of String(str || 'x')) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    return h % 360;
  }

  function coverVars(title) {
    const h = hue(title);
    return '--h1:' + h + ';--h2:' + ((h + 55) % 360);
  }

  function formatMonth(v) {
    if (!v) return '';
    const m = String(v).match(/^(\d{4})(?:-(\d{1,2}))?/);
    if (!m) return String(v);
    if (!m[2]) return m[1];
    try {
      return new Date(+m[1], +m[2] - 1, 1).toLocaleDateString(document.documentElement.lang || 'en', { month: 'short', year: 'numeric' });
    } catch (e) {
      return String(v);
    }
  }

  /* ------------------------------------------------------------ Markdown */
  // A tiny, safe Markdown subset: paragraphs, line breaks, # headings, - lists,
  // 1. lists, > quotes, **bold**, *italic*, `code`, [links](https://...).
  function emphasis(s) {
    return s
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^\w*])\*([^*\n]+)\*(?!\w)/g, '$1<em>$2</em>')
      .replace(/(^|[^\w])_([^_\n]+)_(?!\w)/g, '$1<em>$2</em>');
  }

  function inline(s) {
    const tokens = [];
    const keep = function (html) { return '\u0000' + (tokens.push(html) - 1) + '\u0000'; };
    s = s.replace(/`([^`\n]+)`/g, function (_, c) { return keep('<code>' + c + '</code>'); });
    s = s.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, function (m, text, url) {
      const href = safeUrl(url.replace(/&amp;/g, '&'));
      if (!href) return text;
      const ext = /^https?:/i.test(href);
      return keep('<a href="' + esc(href) + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + emphasis(text) + '</a>');
    });
    s = emphasis(s);
    return s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return tokens[+i]; });
  }

  function md(src) {
    const lines = esc(String(src == null ? '' : src).replace(/\r\n?/g, '\n')).split('\n');
    const out = [];
    let para = [];
    let list = null;
    const flushPara = function () {
      if (para.length) { out.push('<p>' + para.map(inline).join('<br>') + '</p>'); para = []; }
    };
    const flushList = function () {
      if (list) {
        out.push('<' + list.type + '>' + list.items.map(function (i) { return '<li>' + inline(i) + '</li>'; }).join('') + '</' + list.type + '>');
        list = null;
      }
    };
    lines.forEach(function (raw) {
      const line = raw.replace(/\s+$/, '');
      let m;
      if (!line.trim()) { flushPara(); flushList(); return; }
      if ((m = line.match(/^\s*[-*+]\s+(.*)$/))) {
        flushPara();
        if (!list || list.type !== 'ul') { flushList(); list = { type: 'ul', items: [] }; }
        list.items.push(m[1]);
        return;
      }
      if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
        flushPara();
        if (!list || list.type !== 'ol') { flushList(); list = { type: 'ol', items: [] }; }
        list.items.push(m[1]);
        return;
      }
      if ((m = line.match(/^(#{1,3})\s+(.*)$/))) {
        flushPara(); flushList();
        const lvl = m[1].length + 2;
        out.push('<h' + lvl + '>' + inline(m[2]) + '</h' + lvl + '>');
        return;
      }
      if ((m = line.match(/^&gt;\s?(.*)$/))) {
        flushPara(); flushList();
        out.push('<blockquote>' + inline(m[1]) + '</blockquote>');
        return;
      }
      flushList();
      para.push(line);
    });
    flushPara(); flushList();
    return out.join('');
  }

  /* -------------------------------------------------------- Theme/accent */
  function resolveTheme(pref) {
    if (pref === 'system') {
      return global.matchMedia && global.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }
    return pref === 'light' ? 'light' : 'dark';
  }

  function storageGet(key) {
    try { return global.localStorage.getItem(key); } catch (e) { return null; }
  }
  function storageSet(key, val) {
    try { global.localStorage.setItem(key, val); } catch (e) { /* storage unavailable */ }
  }

  function applyTheme(defaultPref) {
    if (defaultPref) storageSet(KEYS.themeDefault, defaultPref);
    const t = resolveTheme(storageGet(KEYS.theme) || defaultPref || storageGet(KEYS.themeDefault) || 'light');
    document.documentElement.setAttribute('data-theme', t);
    return t;
  }

  function toggleTheme() {
    const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    storageSet(KEYS.theme, next);
    document.documentElement.setAttribute('data-theme', next);
    return next;
  }

  function hexToRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function luminance(rgb) {
    const a = rgb.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  }
  function mix(rgb, target, t) {
    return rgb.map(function (v, i) { return Math.round(v + (target[i] - v) * t); });
  }
  function rgbStr(rgb) { return 'rgb(' + rgb.join(' ') + ')'; }

  function applyAccent(hex) {
    const rgb = hexToRgb(hex) || hexToRgb('#ff4f1f');
    const root = document.documentElement.style;
    const lum = luminance(rgb);
    root.setProperty('--accent', rgbStr(rgb));
    root.setProperty('--accent-rgb', rgb.join(' '));
    root.setProperty('--accent-contrast', lum > 0.179 ? '#0b0b12' : '#ffffff');
    // Readable accent text on dark and light backgrounds.
    let dark = rgb; let i = 0;
    while (luminance(dark) < 0.28 && i++ < 10) dark = mix(dark, [255, 255, 255], 0.14);
    let light = rgb; i = 0;
    while (luminance(light) > 0.16 && i++ < 10) light = mix(light, [0, 0, 0], 0.14);
    root.setProperty('--accent-text-dark', rgbStr(dark));
    root.setProperty('--accent-text-light', rgbStr(light));
  }

  /* ---------------------------------------------------------- Data model */
  const DEFAULT_SECTIONS = [
    { id: 'about', label: 'About', title: 'About me', subtitle: '', visible: true },
    { id: 'projects', label: 'Projects', title: 'Selected work', subtitle: '', visible: true },
    { id: 'skills', label: 'Skills', title: 'Skills & tools', subtitle: '', visible: true },
    { id: 'experience', label: 'Experience', title: 'Experience', subtitle: '', visible: true },
    { id: 'testimonials', label: 'Testimonials', title: 'Kind words', subtitle: '', visible: false },
    { id: 'contact', label: 'Contact', title: 'Get in touch', subtitle: '', visible: true }
  ];

  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function str(v) { return v == null ? '' : String(v); }

  // Fill in defaults so the site never breaks on missing/older data.
  function normalize(input) {
    const d = obj(input);
    const out = { version: 1 };

    out.meta = Object.assign({ siteTitle: '', description: '', footerText: '', sample: false }, obj(d.meta));

    const s = Object.assign({
      accent: '#ff4f1f',
      defaultTheme: 'light',
      projectsPerPage: 6,
      showSkillLevels: true,
      formEndpoint: ''
    }, obj(d.settings));
    const known = DEFAULT_SECTIONS.map(function (x) { return x.id; });
    const seen = {};
    const secs = arr(s.sections).filter(function (x) {
      if (!x || known.indexOf(x.id) < 0 || seen[x.id]) return false;
      seen[x.id] = true; return true;
    });
    DEFAULT_SECTIONS.forEach(function (def) { if (!seen[def.id]) secs.push(Object.assign({}, def)); });
    s.sections = secs.map(function (x) {
      const def = DEFAULT_SECTIONS.find(function (y) { return y.id === x.id; });
      return { id: x.id, label: str(x.label != null ? x.label : def.label), title: str(x.title != null ? x.title : def.title), subtitle: str(x.subtitle), visible: x.visible !== false };
    });
    out.settings = s;

    const p = Object.assign({
      name: '', role: '', tagline: '', bio: '', avatar: '', location: '', email: '', resume: '',
      available: false, availabilityText: ''
    }, obj(d.profile));
    p.stats = arr(p.stats).map(function (x) { x = obj(x); return { value: str(x.value), label: str(x.label) }; });
    out.profile = p;

    out.socials = arr(d.socials).map(function (x) {
      x = obj(x);
      return { platform: PLATFORMS[x.platform] ? x.platform : 'other', label: str(x.label), url: str(x.url) };
    });

    const ids = {};
    out.projects = arr(d.projects).map(function (x) {
      x = Object.assign({
        id: '', title: '', summary: '', description: '', image: '', category: '', role: '', date: '',
        liveUrl: '', repoUrl: '', featured: false, visible: true, status: 'completed'
      }, obj(x));
      x.tags = arr(x.tags).map(str).filter(Boolean);
      x.gallery = arr(x.gallery).map(str).filter(Boolean);
      x.featured = !!x.featured;
      x.visible = x.visible !== false;
      if (!STATUSES[x.status]) x.status = 'completed';
      let id = slugify(x.id) || slugify(x.title) || uid('project');
      while (ids[id]) id = id + '-' + Math.random().toString(36).slice(2, 5);
      ids[id] = true;
      x.id = id;
      return x;
    });

    out.skills = arr(d.skills).map(function (c) {
      c = obj(c);
      return {
        category: str(c.category),
        items: arr(c.items).map(function (it) {
          it = typeof it === 'string' ? { name: it } : obj(it);
          const lvl = Math.max(0, Math.min(100, parseInt(it.level, 10) || 0));
          return { name: str(it.name), level: lvl };
        })
      };
    });

    out.experience = arr(d.experience).map(function (e) {
      e = Object.assign({
        type: 'work', title: '', org: '', orgUrl: '', location: '', start: '', end: '', current: false,
        description: '', visible: true
      }, obj(e));
      e.current = !!e.current;
      e.visible = e.visible !== false;
      return e;
    });

    out.testimonials = arr(d.testimonials).map(function (t) {
      t = Object.assign({ quote: '', name: '', role: '', avatar: '', visible: true }, obj(t));
      t.visible = t.visible !== false;
      return t;
    });

    return out;
  }

  global.PF = {
    KEYS: KEYS,
    ICONS: ICONS,
    PLATFORMS: PLATFORMS,
    STATUSES: STATUSES,
    DEFAULT_SECTIONS: DEFAULT_SECTIONS,
    icon: icon,
    esc: esc,
    safeUrl: safeUrl,
    initials: initials,
    slugify: slugify,
    uid: uid,
    coverVars: coverVars,
    formatMonth: formatMonth,
    md: md,
    applyTheme: applyTheme,
    toggleTheme: toggleTheme,
    applyAccent: applyAccent,
    normalize: normalize,
    storageGet: storageGet,
    storageSet: storageSet
  };
})(window);
