/*
 * Public portfolio renderer (editorial design).
 * Reads data/portfolio.json (or the admin draft when opened with ?preview)
 * and renders every section. No build step, no dependencies.
 */
(function () {
  'use strict';

  const PF = window.PF;
  const esc = PF.esc, md = PF.md, icon = PF.icon, safeUrl = PF.safeUrl;

  const params = new URLSearchParams(location.search);
  const PREVIEW = params.has('preview');
  const app = document.getElementById('app');
  const dialog = document.getElementById('project-modal');

  let data = null;
  const ui = { filter: 'all', query: '', shown: 0 };
  let observers = [];

  /* ------------------------------------------------------------ Loading */
  async function load() {
    if (PREVIEW) {
      const raw = PF.storageGet(PF.KEYS.draft);
      if (raw) {
        try { return PF.normalize(JSON.parse(raw)); } catch (e) { /* fall through */ }
      }
    }
    const res = await fetch('data/portfolio.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return PF.normalize(await res.json());
  }

  async function start() {
    try {
      data = await load();
    } catch (err) {
      renderError(err);
      return;
    }
    render(false);
    bindGlobal();
    openFromHash();

    if (PREVIEW) {
      // Live preview: re-render whenever the admin panel saves a draft.
      window.addEventListener('storage', function (e) {
        if (e.key !== PF.KEYS.draft || !e.newValue) return;
        try {
          data = PF.normalize(JSON.parse(e.newValue));
          render(true);
        } catch (err) { /* ignore malformed drafts */ }
      });
    }
  }

  function renderError(err) {
    app.removeAttribute('aria-busy');
    const local = location.protocol === 'file:';
    app.innerHTML =
      '<div class="load-error"><h1>Couldn’t load the portfolio</h1>' +
      '<p>The content file <code>data/portfolio.json</code> could not be loaded (' + esc(err.message) + ').</p>' +
      (local
        ? '<p>Browsers block loading files directly from disk. Start a tiny local server in this folder instead:</p><pre>python3 -m http.server 8000</pre><p>then open <code>http://localhost:8000</code>.</p>'
        : '<p>Check that the file exists and contains valid JSON.</p>') +
      '</div>';
  }

  /* ------------------------------------------------------------ Helpers */
  const visible = function (list) { return list.filter(function (x) { return x && x.visible !== false; }); };
  const pad = function (n) { return String(n).padStart(2, '0'); };

  // Italicise the last word of a heading ("Selected <em>work</em>").
  function emLast(text) {
    const t = esc(String(text || '').trim());
    const i = t.lastIndexOf(' ');
    return i < 0 ? '<em>' + t + '</em>' : t.slice(0, i + 1) + '<em>' + t.slice(i + 1) + '</em>';
  }
  // Italicise the first word ("<em>Software</em> Developer").
  function emFirst(text) {
    const t = esc(String(text || '').trim());
    const i = t.indexOf(' ');
    return i < 0 ? '<em>' + t + '</em>' : '<em>' + t.slice(0, i) + '</em>' + t.slice(i);
  }

  function year(v) {
    const m = String(v || '').match(/^(\d{4})/);
    return m ? m[1] : '';
  }

  function hasContent(id) {
    const p = data.profile;
    switch (id) {
      case 'about': return !!(p.bio.trim() || p.stats.some(function (s) { return s.value || s.label; }));
      case 'projects': return visible(data.projects).length > 0;
      case 'skills': return data.skills.some(function (c) { return c.items.some(function (i) { return i.name; }); });
      case 'experience': return visible(data.experience).length > 0;
      case 'testimonials': return visible(data.testimonials).some(function (t) { return t.quote; });
      case 'contact': return true;
      default: return false;
    }
  }

  function activeSections() {
    return data.settings.sections.filter(function (s) { return s.visible && hasContent(s.id); });
  }

  function linkAttrs(url) {
    const href = safeUrl(url);
    if (!href) return null;
    const external = /^https?:/i.test(href) || /\.(pdf|docx?)$/i.test(href);
    return 'href="' + esc(href) + '"' + (external ? ' target="_blank" rel="noopener"' : '');
  }

  function socialList() {
    return data.socials.map(function (s) {
      if (!s.url.trim()) return null;
      const pl = PF.PLATFORMS[s.platform] || PF.PLATFORMS.other;
      let url = s.url.trim();
      if (s.platform === 'email' && !/^mailto:/i.test(url)) url = 'mailto:' + url;
      const href = safeUrl(url);
      if (!href) return null;
      return { href: href, label: s.label || pl.label, icon: pl.icon, ext: /^https?:/i.test(href) };
    }).filter(Boolean);
  }

  function textLinks(cls) {
    return socialList().map(function (s) {
      return '<a class="' + cls + '" href="' + esc(s.href) + '"' + (s.ext ? ' target="_blank" rel="noopener me"' : '') + '>' +
        esc(s.label) + icon('arrow-up-right') + '</a>';
    }).join('');
  }

  function coverHTML(p, n) {
    if (p.image && safeUrl(p.image)) {
      return '<img src="' + esc(safeUrl(p.image)) + '" alt="" loading="lazy" decoding="async">';
    }
    return '<div class="gen" style="' + PF.coverVars(p.title) + '" aria-hidden="true">' +
      '<span class="gen-fig">Fig. ' + pad(n || 1) + '</span>' +
      '<span class="gen-title">' + esc(p.title || 'Untitled') + '</span>' +
    '</div>';
  }

  function statusBadge(status) {
    if (!status || status === 'completed') return '';
    return '<span class="badge badge-' + esc(status) + '">' + esc(PF.STATUSES[status] || status) + '</span>';
  }

  function dateRange(e) {
    const s = PF.formatMonth(e.start);
    const end = e.current ? 'Present' : PF.formatMonth(e.end);
    return [s, end].filter(Boolean).join(' — ');
  }

  /* ------------------------------------------------------------ Header */
  function headerHTML(secs) {
    const p = data.profile;
    return '<a class="skip-link" href="#main">Skip to content</a>' +
      '<header class="hd" id="nav"><div class="wrap hd-in">' +
        '<a class="logo" href="#home" aria-label="' + esc(p.name || 'Home') + ' — home">' + esc(p.name || 'Portfolio') + '<span class="logo-dot">.</span></a>' +
        '<nav class="hd-nav" id="nav-links" aria-label="Primary">' +
          secs.map(function (s, i) {
            return '<a href="#' + s.id + '" data-nav="' + s.id + '"><span class="num">' + pad(i + 1) + '</span>' + esc(s.label) + '</a>';
          }).join('') +
          (p.resume && linkAttrs(p.resume) ? '<a class="hd-cv" ' + linkAttrs(p.resume) + '><span class="num">CV</span>Résumé</a>' : '') +
        '</nav>' +
        '<div class="hd-actions">' +
          '<button class="round-btn" id="theme-toggle" type="button" aria-label="Switch light / dark theme">' + icon('moon', 'i-moon') + icon('sun', 'i-sun') + '</button>' +
          '<button class="menu-btn" id="menu-toggle" type="button" aria-expanded="false" aria-controls="nav-links"><span class="m-open">Menu</span><span class="m-close">Close</span></button>' +
        '</div>' +
      '</div></header>';
  }

  /* ------------------------------------------------------------ Hero */
  function tickerHTML() {
    let words = [];
    data.skills.forEach(function (c) { c.items.forEach(function (i) { if (i.name) words.push(i.name); }); });
    if (!words.length) visible(data.projects).forEach(function (p) { p.tags.forEach(function (t) { if (words.indexOf(t) < 0) words.push(t); }); });
    if (!words.length) return '';
    while (words.length < 12) words = words.concat(words);
    const run = words.map(function (w) { return '<span>' + esc(w) + '</span><b aria-hidden="true">✦</b>'; }).join('');
    return '<div class="ticker" aria-hidden="true"><div class="ticker-track">' + run + run + '</div></div>';
  }

  function longestWord(text) {
    return Math.max(4, ...String(text).split(/\s+/).map(function (w) { return w.length; }));
  }

  function heroHTML(secs) {
    const p = data.profile;
    const ids = secs.map(function (s) { return s.id; });
    const name = p.name || 'Hello';
    const links = textLinks('tlink');
    return '<section class="hero" id="home">' +
      '<div class="wrap">' +
        '<div class="hero-meta">' +
          '<span>Portfolio — ' + new Date().getFullYear() + '</span>' +
          (p.location ? '<span class="hide-sm">Based in ' + esc(p.location) + '</span>' : '') +
          (p.available ? '<span class="avail"><i></i>' + esc(p.availabilityText || 'Available for work') + '</span>' : '<span></span>') +
        '</div>' +
        '<div class="hero-grid">' +
          '<h1 class="hero-name' + (name.length > 11 ? ' is-long' : '') + '" style="--lw:' + longestWord(name) + '">' + esc(name) + '</h1>' +
          '<div class="hero-left">' +
            (p.role ? '<p class="hero-role">' + emFirst(p.role) + '</p>' : '') +
            (p.tagline ? '<p class="hero-tagline">' + esc(p.tagline) + '</p>' : '') +
            '<div class="hero-cta">' +
              (ids.indexOf('projects') >= 0 ? '<a class="btn btn-ink" href="#projects">See my work' + icon('arrow-right') + '</a>' : '') +
              (ids.indexOf('contact') >= 0 ? '<a class="btn btn-line" href="#contact">Get in touch</a>' : '') +
            '</div>' +
            (links ? '<div class="hero-links">' + links + '</div>' : '') +
          '</div>' +
          '<figure class="portrait">' +
            '<div class="portrait-frame">' +
              (p.avatar && safeUrl(p.avatar)
                ? '<img src="' + esc(safeUrl(p.avatar)) + '" alt="' + esc(p.name) + '" width="480" height="600">'
                : '<div class="portrait-fallback" aria-hidden="true">' + esc(PF.initials(p.name) || '✦') + '</div>') +
            '</div>' +
            '<figcaption><span>Fig. 00</span><span>' + esc([p.name, p.location].filter(Boolean).join(', ')) + '</span></figcaption>' +
          '</figure>' +
        '</div>' +
      '</div>' +
      tickerHTML() +
    '</section>';
  }

  /* ------------------------------------------------------------ Sections */
  function sectionHead(s, n) {
    return '<header class="sec-hd reveal">' +
      '<div class="sec-tag"><span class="n">(' + pad(n) + ')</span><span>' + esc(s.label) + '</span></div>' +
      '<div class="sec-hd-main">' +
        '<h2 class="sec-title">' + emLast(s.title || s.label) + '</h2>' +
        (s.subtitle ? '<p class="sec-sub">' + esc(s.subtitle) + '</p>' : '') +
      '</div>' +
    '</header>';
  }

  function aboutHTML() {
    const p = data.profile;
    const stats = p.stats.filter(function (s) { return s.value || s.label; });
    const facts = [
      p.location ? '<li>' + icon('map-pin') + '<span>' + esc(p.location) + '</span></li>' : '',
      p.email ? '<li>' + icon('mail') + '<a class="lc" href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a></li>' : '',
      p.resume && linkAttrs(p.resume) ? '<li>' + icon('file-text') + '<a ' + linkAttrs(p.resume) + '>Download résumé</a></li>' : '',
      p.available ? '<li><i class="dot"></i><span>' + esc(p.availabilityText || 'Available for work') + '</span></li>' : ''
    ].join('');
    return '<div class="g12">' +
      '<aside class="c-l3 reveal">' + (facts ? '<ul class="facts">' + facts + '</ul>' : '') + '</aside>' +
      '<div class="c-r9">' +
        '<div class="prose prose-lg reveal">' + md(p.bio) + '</div>' +
        (stats.length ? '<dl class="stats">' + stats.map(function (s, i) {
          return '<div class="reveal" style="--d:' + i + '"><dt>' + esc(s.label) + '</dt><dd>' + esc(s.value) + '</dd></div>';
        }).join('') + '</dl>' : '') +
      '</div>' +
    '</div>';
  }

  function projectList() {
    return visible(data.projects)
      .map(function (p, i) { return { p: p, i: i }; })
      .sort(function (a, b) { return (b.p.featured - a.p.featured) || (a.i - b.i); })
      .map(function (x) { return x.p; });
  }

  function projectsHTML() {
    const list = projectList();
    const counts = {};
    list.forEach(function (p) { if (p.category) counts[p.category] = (counts[p.category] || 0) + 1; });
    const cats = Object.keys(counts);
    if (ui.filter !== 'all' && !counts[ui.filter]) ui.filter = 'all';
    const tabs = cats.length > 1
      ? '<div class="tabs" role="group" aria-label="Filter projects by category">' +
          '<button type="button" class="tab" data-filter="all" aria-pressed="' + (ui.filter === 'all') + '">All<sup>' + list.length + '</sup></button>' +
          cats.map(function (c) {
            return '<button type="button" class="tab" data-filter="' + esc(c) + '" aria-pressed="' + (ui.filter === c) + '">' + esc(c) + '<sup>' + counts[c] + '</sup></button>';
          }).join('') +
        '</div>'
      : '<div></div>';
    const search = list.length > 4
      ? '<label class="find">' + icon('search') + '<input type="search" id="project-search" placeholder="Search work or tech" aria-label="Search projects" value="' + esc(ui.query) + '"></label>'
      : '';
    return '<div class="work-bar reveal">' + tabs + search + '</div>' +
      '<div class="work-grid" id="projects-grid" aria-live="polite"></div>' +
      '<div class="work-more" id="projects-more"></div>';
  }

  let featureCount = 0;
  function cardHTML(p, i) {
    const n = i + 1;
    const live = p.liveUrl && linkAttrs(p.liveUrl);
    const repo = p.repoUrl && linkAttrs(p.repoUrl);
    let cls = 'work';
    if (p.featured) { cls += ' is-feature' + (featureCount % 2 ? ' flip' : ''); featureCount++; }
    return '<article class="' + cls + '" style="--i:' + (i % 10) + '">' +
      '<a class="work-link" href="#project/' + encodeURIComponent(p.id) + '" aria-label="View project: ' + esc(p.title) + '"></a>' +
      '<div class="work-media">' + coverHTML(p, n) +
        '<div class="work-badges">' + (p.featured ? '<span class="badge badge-feature">Featured</span>' : '') + statusBadge(p.status) + '</div>' +
      '</div>' +
      '<div class="work-info">' +
        '<div class="work-top"><span>' + pad(n) + '</span>' + (p.category ? '<span>' + esc(p.category) + '</span>' : '') + (p.date ? '<span>' + esc(year(p.date)) + '</span>' : '') + '</div>' +
        '<h3 class="work-title">' + esc(p.title || 'Untitled project') + icon('arrow-up-right') + '</h3>' +
        (p.summary ? '<p class="work-sum">' + esc(p.summary) + '</p>' : '') +
        (p.tags.length ? '<p class="work-tags">' + p.tags.map(esc).join(' <span>/</span> ') + '</p>' : '') +
        ((live || repo) ? '<div class="work-links">' +
          (live ? '<a class="tlink" ' + live + '>Live site' + icon('arrow-up-right') + '</a>' : '') +
          (repo ? '<a class="tlink" ' + repo + '>Source code' + icon('arrow-up-right') + '</a>' : '') +
        '</div>' : '') +
      '</div>' +
    '</article>';
  }

  function filteredProjects() {
    const q = ui.query.trim().toLowerCase();
    return projectList().filter(function (p) {
      if (ui.filter !== 'all' && p.category !== ui.filter) return false;
      if (!q) return true;
      return [p.title, p.summary, p.category, p.role].concat(p.tags).join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }

  function renderProjects() {
    const grid = document.getElementById('projects-grid');
    const more = document.getElementById('projects-more');
    if (!grid) return;
    const per = Math.max(1, parseInt(data.settings.projectsPerPage, 10) || 6);
    if (!ui.shown) ui.shown = per;
    const items = filteredProjects();
    const shown = items.slice(0, ui.shown);
    featureCount = 0;
    grid.innerHTML = shown.length
      ? shown.map(cardHTML).join('')
      : '<div class="empty"><p>Nothing matches “' + esc(ui.query) + '”.</p></div>';
    more.innerHTML = items.length > ui.shown
      ? '<button type="button" class="btn btn-line" id="show-more">Show more work <span class="muted">(' + (items.length - ui.shown) + ')</span></button>'
      : '';
  }

  function skillsHTML() {
    const showLevels = data.settings.showSkillLevels;
    return '<div class="skills">' + data.skills.filter(function (c) { return c.items.some(function (i) { return i.name; }); }).map(function (c, n) {
      const items = c.items.filter(function (i) { return i.name; });
      const rows = showLevels ? items.filter(function (i) { return i.level > 0; }) : [];
      const tags = showLevels ? items.filter(function (i) { return !(i.level > 0); }) : items;
      return '<div class="skill-col reveal" style="--d:' + n + '">' +
        '<h3><span class="n">' + pad(n + 1) + '</span>' + esc(c.category || 'Skills') + '</h3>' +
        (rows.length ? '<ul class="skill-list">' + rows.map(function (i) {
          return '<li><span>' + esc(i.name) + '</span><span class="lvl">' + i.level + '</span>' +
            '<i style="--w:' + i.level + '%" role="presentation"></i></li>';
        }).join('') + '</ul>' : '') +
        (tags.length ? '<ul class="skill-tags">' + tags.map(function (i) { return '<li>' + esc(i.name) + '</li>'; }).join('') + '</ul>' : '') +
      '</div>';
    }).join('') + '</div>';
  }

  function experienceHTML() {
    return '<ol class="xp">' + visible(data.experience).map(function (e) {
      const org = e.org ? (e.orgUrl && linkAttrs(e.orgUrl) ? '<a ' + linkAttrs(e.orgUrl) + '>' + esc(e.org) + '</a>' : esc(e.org)) : '';
      const meta = [org, e.location ? esc(e.location) : ''].filter(Boolean).join(' · ');
      const type = e.type === 'education' ? 'Education' : (e.type === 'work' ? 'Work' : 'Other');
      return '<li class="xp-row reveal">' +
        '<span class="xp-when">' + esc(dateRange(e)) + '</span>' +
        '<div class="xp-main">' +
          '<h3>' + esc(e.title) + '</h3>' +
          (meta ? '<p class="xp-org">' + meta + '</p>' : '') +
          (e.description ? '<div class="prose">' + md(e.description) + '</div>' : '') +
        '</div>' +
        '<span class="xp-type">' + type + '</span>' +
      '</li>';
    }).join('') + '</ol>';
  }

  function testimonialsHTML() {
    return '<div class="quotes">' + visible(data.testimonials).filter(function (t) { return t.quote; }).map(function (t, i) {
      return '<figure class="q reveal" style="--d:' + i + '">' +
        '<blockquote>' + esc(t.quote) + '</blockquote>' +
        '<figcaption>' +
          (t.avatar && safeUrl(t.avatar) ? '<img src="' + esc(safeUrl(t.avatar)) + '" alt="" loading="lazy">' : '<span class="q-av">' + esc(PF.initials(t.name) || '✦') + '</span>') +
          '<span><strong>' + esc(t.name) + '</strong>' + (t.role ? ' — ' + esc(t.role) : '') + '</span>' +
        '</figcaption>' +
      '</figure>';
    }).join('') + '</div>';
  }

  function contactHTML() {
    const p = data.profile;
    const endpoint = safeUrl(data.settings.formEndpoint);
    const socials = socialList().filter(function (s) { return !/^mailto:/i.test(s.href) || s.href.slice(7) !== p.email; });
    const showForm = !!(endpoint || p.email);
    return '<div class="contact' + (showForm ? '' : ' no-form') + '">' +
      '<div class="contact-main reveal">' +
        (p.email
          ? '<a class="mail-big" href="mailto:' + esc(p.email) + '"><span>' + esc(p.email) + '</span>' + icon('arrow-up-right') + '</a>' +
            '<button type="button" class="copy" data-copy="' + esc(p.email) + '">' + icon('copy') + '<span>Copy email</span></button>'
          : '') +
        (socials.length ? '<ul class="contact-links">' + socials.map(function (s) {
          return '<li><a href="' + esc(s.href) + '"' + (s.ext ? ' target="_blank" rel="noopener me"' : '') + '><span>' + icon(s.icon) + esc(s.label) + '</span>' + icon('arrow-up-right') + '</a></li>';
        }).join('') + '</ul>' : '') +
      '</div>' +
      (showForm
        ? '<form class="form reveal" id="contact-form" novalidate>' +
            '<p class="form-title">Or send a message</p>' +
            '<label><span>Your name</span><input name="name" required autocomplete="name"></label>' +
            '<label><span>Your email</span><input type="email" name="email" required autocomplete="email"></label>' +
            '<label><span>Message</span><textarea name="message" rows="4" required></textarea></label>' +
            '<input type="text" name="_gotcha" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">' +
            '<button class="btn btn-ink" type="submit"><span>Send message</span>' + icon('arrow-right') + '</button>' +
            '<p class="form-status" role="status" aria-live="polite">' + (endpoint ? '' : 'Opens your email app with the message ready to send.') + '</p>' +
          '</form>'
        : '') +
    '</div>';
  }

  const SECTION_RENDERERS = {
    about: aboutHTML,
    projects: projectsHTML,
    skills: skillsHTML,
    experience: experienceHTML,
    testimonials: testimonialsHTML,
    contact: contactHTML
  };

  function footerHTML() {
    const p = data.profile;
    const name = p.name || 'Portfolio';
    return '<footer class="ft"><div class="wrap">' +
      '<div class="ft-row">' +
        '<span>© ' + new Date().getFullYear() + ' ' + esc(p.name) + '</span>' +
        (data.meta.footerText ? '<span class="hide-sm">' + esc(data.meta.footerText) + '</span>' : '') +
        '<a href="#home" class="back-top">Back to top' + icon('arrow-up') + '</a>' +
      '</div>' +
      '<div class="ft-word" aria-hidden="true" style="--len:' + Math.max(4, name.length) + '">' + esc(name) + '<span>.</span></div>' +
    '</div></footer>';
  }

  /* ------------------------------------------------------------ Render */
  function setMeta() {
    const p = data.profile;
    const title = data.meta.siteTitle || [p.name, p.role].filter(Boolean).join(' — ') || 'Portfolio';
    document.title = (PREVIEW ? '[Preview] ' : '') + title;
    const desc = data.meta.description || p.tagline;
    if (desc) {
      const m = document.querySelector('meta[name="description"]');
      if (m) m.setAttribute('content', desc);
    }
    PF.applyAccent(data.settings.accent);
    PF.applyTheme(data.settings.defaultTheme);
  }

  function render(keepScroll) {
    const y = window.scrollY;
    observers.forEach(function (o) { o.disconnect(); });
    observers = [];
    setMeta();

    const secs = activeSections();
    let html = headerHTML(secs) + '<main id="main">' + heroHTML(secs);
    secs.forEach(function (s, i) {
      html += '<section class="sec sec-' + s.id + '" id="' + s.id + '"><div class="wrap">' +
        sectionHead(s, i + 1) + SECTION_RENDERERS[s.id](s) + '</div></section>';
    });
    html += '</main>' + footerHTML();
    if (PREVIEW) {
      html += '<div class="preview-bar" role="status">' + icon('eye') +
        '<span><strong>Preview</strong> — your unpublished draft, updating live.</span>' +
        '<a href="./">Exit</a></div>';
    }

    app.innerHTML = html;
    app.removeAttribute('aria-busy');
    ui.shown = 0;
    renderProjects();
    setupObservers(keepScroll);
    onScroll();
    if (keepScroll) window.scrollTo(0, y);
  }

  /* ------------------------------------------------------------ Behaviour */
  function setupObservers(instant) {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const els = app.querySelectorAll('.reveal');
    if (instant || reduce || !('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('in'); });
    } else {
      const io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
      els.forEach(function (el) { io.observe(el); });
      observers.push(io);
    }

    if ('IntersectionObserver' in window) {
      const links = app.querySelectorAll('[data-nav]');
      const spy = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          links.forEach(function (a) { a.classList.toggle('active', a.getAttribute('data-nav') === en.target.id); });
        });
      }, { rootMargin: '-45% 0px -50% 0px' });
      app.querySelectorAll('main > section[id]').forEach(function (s) { spy.observe(s); });
      observers.push(spy);
    }
  }

  function onScroll() {
    const nav = document.getElementById('nav');
    if (nav) nav.classList.toggle('scrolled', window.scrollY > 8);
  }

  function closeMenu() {
    const links = document.getElementById('nav-links');
    const btn = document.getElementById('menu-toggle');
    if (links) links.classList.remove('open');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('menu-open');
  }

  let searchTimer;
  function bindGlobal() {
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('hashchange', openFromHash);

    document.addEventListener('click', function (e) {
      const t = e.target.closest('button, a');
      if (!t) return;

      if (t.id === 'theme-toggle') { PF.toggleTheme(); return; }
      if (t.id === 'menu-toggle') {
        const links = document.getElementById('nav-links');
        const open = !links.classList.contains('open');
        links.classList.toggle('open', open);
        t.setAttribute('aria-expanded', String(open));
        document.body.classList.toggle('menu-open', open);
        return;
      }
      if (t.closest('.hd-nav')) closeMenu();

      if (t.hasAttribute('data-filter')) {
        ui.filter = t.getAttribute('data-filter');
        ui.shown = 0;
        document.querySelectorAll('[data-filter]').forEach(function (c) {
          c.setAttribute('aria-pressed', String(c === t));
        });
        renderProjects();
        return;
      }
      if (t.id === 'show-more') {
        ui.shown += Math.max(1, parseInt(data.settings.projectsPerPage, 10) || 6);
        renderProjects();
        return;
      }
      if (t.hasAttribute('data-copy')) {
        copyText(t.getAttribute('data-copy'), t);
        return;
      }
      if (t.hasAttribute('data-close')) { dialog.close(); }
    });

    document.addEventListener('input', function (e) {
      if (e.target.id !== 'project-search') return;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () {
        ui.query = e.target.value;
        ui.shown = 0;
        renderProjects();
      }, 120);
    });

    document.addEventListener('submit', function (e) {
      if (e.target.id === 'contact-form') { e.preventDefault(); submitContact(e.target); }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeMenu();
    });

    dialog.addEventListener('click', function (e) {
      if (e.target === dialog) dialog.close(); // click on backdrop
    });
    dialog.addEventListener('close', function () {
      if (/^#project\//.test(location.hash)) {
        history.replaceState(null, '', location.pathname + location.search + '#projects');
      }
    });
  }

  function copyText(text, btn) {
    const label = btn.querySelector('span');
    const done = function () {
      if (!label) return;
      const old = label.textContent;
      label.textContent = 'Copied!';
      btn.classList.add('copied');
      setTimeout(function () { label.textContent = old; btn.classList.remove('copied'); }, 1600);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { window.prompt('Copy this:', text); });
    } else {
      window.prompt('Copy this:', text);
    }
  }

  async function submitContact(form) {
    const status = form.querySelector('.form-status');
    const btn = form.querySelector('button[type="submit"]');
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const email = String(fd.get('email') || '').trim();
    const message = String(fd.get('message') || '').trim();
    if (!name || !email || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      status.textContent = 'Please fill in your name, a valid email and a message.';
      status.className = 'form-status error';
      return;
    }
    if (fd.get('_gotcha')) return; // bot trap

    const endpoint = safeUrl(data.settings.formEndpoint);
    if (!endpoint) {
      const to = data.profile.email;
      const subject = 'Hello from ' + name;
      const body = message + '\n\n— ' + name + ' (' + email + ')';
      window.location.href = 'mailto:' + encodeURIComponent(to).replace(/%40/g, '@') + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
      return;
    }

    btn.disabled = true;
    status.textContent = 'Sending…';
    status.className = 'form-status';
    try {
      const res = await fetch(endpoint, { method: 'POST', body: fd, headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      form.reset();
      status.textContent = 'Thanks! Your message has been sent. I’ll get back to you soon.';
      status.className = 'form-status success';
    } catch (err) {
      status.textContent = 'Sorry, the message could not be sent. Please email me directly instead.';
      status.className = 'form-status error';
    } finally {
      btn.disabled = false;
    }
  }

  /* ------------------------------------------------------------ Project sheet */
  function openFromHash() {
    const m = location.hash.match(/^#project\/(.+)$/);
    if (m) openProject(decodeURIComponent(m[1]));
    else if (dialog.open) dialog.close();
  }

  function openProject(id) {
    if (!data) return;
    const list = projectList();
    const idx = list.findIndex(function (x) { return x.id === id; });
    if (idx < 0) return;
    const p = list[idx];
    const n = idx + 1;
    const live = p.liveUrl && linkAttrs(p.liveUrl);
    const repo = p.repoUrl && linkAttrs(p.repoUrl);
    const facts = [
      p.role ? ['Role', esc(p.role)] : null,
      p.date ? ['Date', esc(PF.formatMonth(p.date))] : null,
      p.category ? ['Category', esc(p.category)] : null,
      ['Status', esc(PF.STATUSES[p.status] || p.status)],
      p.tags.length ? ['Stack', p.tags.map(esc).join(', ')] : null
    ].filter(Boolean);
    const gallery = p.gallery.map(safeUrl).filter(Boolean);
    const next = list[(idx + 1) % list.length];

    dialog.innerHTML =
      '<div class="sheet">' +
        '<div class="sheet-bar"><span>Project ' + pad(n) + ' / ' + pad(list.length) + '</span>' +
          '<button type="button" class="sheet-close" data-close>Close' + icon('x') + '</button></div>' +
        '<div class="sheet-media">' + coverHTML(p, n) + '</div>' +
        '<div class="sheet-body">' +
          '<h2 id="modal-title">' + esc(p.title) + '</h2>' +
          (p.summary ? '<p class="sheet-lead">' + esc(p.summary) + '</p>' : '') +
          ((live || repo) ? '<div class="sheet-actions">' +
            (live ? '<a class="btn btn-ink" ' + live + '>Visit live site' + icon('arrow-up-right') + '</a>' : '') +
            (repo ? '<a class="btn btn-line" ' + repo + '>Source code' + icon('github') + '</a>' : '') +
          '</div>' : '') +
          '<dl class="sheet-facts">' + facts.map(function (f) { return '<div><dt>' + f[0] + '</dt><dd>' + f[1] + '</dd></div>'; }).join('') + '</dl>' +
          (p.description ? '<div class="prose">' + md(p.description) + '</div>' : '') +
          (gallery.length ? '<div class="sheet-gallery">' + gallery.map(function (g) {
            return '<a href="' + esc(g) + '" target="_blank" rel="noopener"><img src="' + esc(g) + '" alt="Screenshot of ' + esc(p.title) + '" loading="lazy"></a>';
          }).join('') + '</div>' : '') +
          (next && next !== p ? '<a class="sheet-next" href="#project/' + encodeURIComponent(next.id) + '"><span>Next project</span><strong>' + esc(next.title) + '</strong>' + icon('arrow-right') + '</a>' : '') +
        '</div>' +
      '</div>';
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    const close = dialog.querySelector('.sheet-close');
    if (close) close.focus();
  }

  start();
})();
