/*
 * Public portfolio renderer.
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

  function socialsHTML(cls) {
    return data.socials.map(function (s) {
      if (!s.url.trim()) return '';
      const pl = PF.PLATFORMS[s.platform] || PF.PLATFORMS.other;
      let url = s.url.trim();
      if (s.platform === 'email' && !/^mailto:/i.test(url)) url = 'mailto:' + url;
      const href = safeUrl(url);
      if (!href) return '';
      const label = s.label || pl.label;
      const ext = /^https?:/i.test(href);
      return '<a class="' + (cls || 'social') + '" href="' + esc(href) + '"' + (ext ? ' target="_blank" rel="noopener me"' : '') +
        ' aria-label="' + esc(label) + '" title="' + esc(label) + '">' + icon(pl.icon) + '</a>';
    }).join('');
  }

  function coverHTML(p) {
    if (p.image && safeUrl(p.image)) {
      return '<img src="' + esc(safeUrl(p.image)) + '" alt="" loading="lazy" decoding="async">';
    }
    return '<div class="cover-gen" style="' + PF.coverVars(p.title) + '" aria-hidden="true"><span>' + esc(PF.initials(p.title) || '•') + '</span></div>';
  }

  function statusPill(status) {
    if (!status || status === 'completed') return '';
    return '<span class="pill pill-status pill-' + esc(status) + '">' + esc(PF.STATUSES[status] || status) + '</span>';
  }

  function dateRange(e) {
    const s = PF.formatMonth(e.start);
    const end = e.current ? 'Present' : PF.formatMonth(e.end);
    return [s, end].filter(Boolean).join(' — ');
  }

  /* ------------------------------------------------------------ Sections */
  function navHTML(secs) {
    const p = data.profile;
    return '<a class="skip-link" href="#main">Skip to content</a>' +
      '<header class="nav" id="nav"><div class="container nav-inner">' +
        '<a class="brand" href="#home" aria-label="' + esc(p.name || 'Home') + '">' +
          '<span class="brand-mark">' + esc(PF.initials(p.name) || '•') + '</span>' +
          '<span class="brand-name">' + esc(p.name) + '</span>' +
        '</a>' +
        '<nav class="nav-links" id="nav-links" aria-label="Primary">' +
          secs.map(function (s) { return '<a href="#' + s.id + '" data-nav="' + s.id + '">' + esc(s.label) + '</a>'; }).join('') +
          (p.resume && linkAttrs(p.resume) ? '<a class="btn btn-sm btn-primary nav-cta" ' + linkAttrs(p.resume) + '>' + icon('file-text') + 'Résumé</a>' : '') +
        '</nav>' +
        '<div class="nav-actions">' +
          '<button class="icon-btn" id="theme-toggle" type="button" aria-label="Toggle light / dark theme">' + icon('sun', 'i-sun') + icon('moon', 'i-moon') + '</button>' +
          '<button class="icon-btn nav-menu-btn" id="menu-toggle" type="button" aria-label="Menu" aria-expanded="false" aria-controls="nav-links">' + icon('menu', 'i-menu') + icon('x', 'i-close') + '</button>' +
        '</div>' +
      '</div></header>';
  }

  function heroHTML(secs) {
    const p = data.profile;
    const ids = secs.map(function (s) { return s.id; });
    const socials = socialsHTML('social');
    return '<section class="hero" id="home">' +
      '<div class="hero-bg" aria-hidden="true"><div class="hero-glow"></div><div class="hero-grid"></div></div>' +
      '<div class="container hero-inner">' +
        '<div class="hero-copy">' +
          (p.available ? '<span class="badge-available"><span class="dot"></span>' + esc(p.availabilityText || 'Available for work') + '</span>' : '') +
          '<h1 class="hero-title">' + (p.name ? 'Hi, I’m <span class="grad">' + esc(p.name) + '</span>' : 'Hello there') + '</h1>' +
          (p.role ? '<p class="hero-role">' + esc(p.role) + '</p>' : '') +
          (p.tagline ? '<p class="hero-tagline">' + esc(p.tagline) + '</p>' : '') +
          '<div class="hero-cta">' +
            (ids.indexOf('projects') >= 0 ? '<a class="btn btn-primary" href="#projects">View my work' + icon('arrow-right') + '</a>' : '') +
            (ids.indexOf('contact') >= 0 ? '<a class="btn btn-ghost" href="#contact">Get in touch</a>' : '') +
          '</div>' +
          (socials ? '<div class="hero-socials">' + socials + '</div>' : '') +
        '</div>' +
        '<div class="hero-visual">' +
          '<div class="avatar-wrap">' +
            '<div class="avatar-ring" aria-hidden="true"></div>' +
            (p.avatar && safeUrl(p.avatar)
              ? '<img class="avatar" src="' + esc(safeUrl(p.avatar)) + '" alt="' + esc(p.name) + '" width="360" height="360">'
              : '<div class="avatar avatar-fallback" aria-hidden="true">' + esc(PF.initials(p.name) || '•') + '</div>') +
            (p.location ? '<span class="float-chip chip-a">' + icon('map-pin') + esc(p.location) + '</span>' : '') +
            (p.role ? '<span class="float-chip chip-b">' + icon('code') + esc(p.role) + '</span>' : '') +
          '</div>' +
        '</div>' +
      '</div>' +
      (secs.length ? '<a class="scroll-cue" href="#' + secs[0].id + '" aria-label="Scroll down"><span></span></a>' : '') +
    '</section>';
  }

  function sectionHead(s, n) {
    return '<header class="section-head reveal">' +
      '<span class="kicker">' + String(n).padStart(2, '0') + ' / ' + esc(s.label) + '</span>' +
      '<h2>' + esc(s.title || s.label) + '</h2>' +
      (s.subtitle ? '<p>' + esc(s.subtitle) + '</p>' : '') +
    '</header>';
  }

  function aboutHTML() {
    const p = data.profile;
    const stats = p.stats.filter(function (s) { return s.value || s.label; });
    const facts = [
      p.location ? '<li>' + icon('map-pin') + '<span>' + esc(p.location) + '</span></li>' : '',
      p.email ? '<li>' + icon('mail') + '<a href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a></li>' : '',
      p.resume && linkAttrs(p.resume) ? '<li>' + icon('file-text') + '<a ' + linkAttrs(p.resume) + '>Download my résumé</a></li>' : ''
    ].join('');
    return '<div class="about-grid' + (stats.length ? '' : ' no-stats') + '">' +
      '<div class="about-bio reveal">' +
        '<div class="prose">' + md(p.bio) + '</div>' +
        (facts ? '<ul class="facts">' + facts + '</ul>' : '') +
      '</div>' +
      (stats.length ? '<div class="stats">' + stats.map(function (s, i) {
        return '<div class="stat reveal" style="--d:' + i + '"><span class="stat-value">' + esc(s.value) + '</span><span class="stat-label">' + esc(s.label) + '</span></div>';
      }).join('') + '</div>' : '') +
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
    const chips = cats.length > 1
      ? '<div class="chips" role="group" aria-label="Filter projects by category">' +
          '<button type="button" class="chip" data-filter="all" aria-pressed="' + (ui.filter === 'all') + '">All <span>' + list.length + '</span></button>' +
          cats.map(function (c) {
            return '<button type="button" class="chip" data-filter="' + esc(c) + '" aria-pressed="' + (ui.filter === c) + '">' + esc(c) + ' <span>' + counts[c] + '</span></button>';
          }).join('') +
        '</div>'
      : '<div></div>';
    const search = list.length > 4
      ? '<label class="search">' + icon('search') + '<input type="search" id="project-search" placeholder="Search projects or tech…" aria-label="Search projects" value="' + esc(ui.query) + '"></label>'
      : '';
    return '<div class="projects-toolbar reveal">' + chips + search + '</div>' +
      '<div class="projects-grid" id="projects-grid" aria-live="polite"></div>' +
      '<div class="projects-more" id="projects-more"></div>';
  }

  function cardHTML(p, i) {
    const tags = p.tags.slice(0, 4);
    const live = p.liveUrl && linkAttrs(p.liveUrl);
    const repo = p.repoUrl && linkAttrs(p.repoUrl);
    return '<article class="card project-card" style="--i:' + (i % 12) + '">' +
      '<a class="card-link" href="#project/' + encodeURIComponent(p.id) + '" aria-label="View details: ' + esc(p.title) + '"></a>' +
      '<div class="card-cover">' + coverHTML(p) +
        '<div class="card-badges">' + (p.featured ? '<span class="pill pill-accent">' + icon('star') + 'Featured</span>' : '') + statusPill(p.status) + '</div>' +
      '</div>' +
      '<div class="card-body">' +
        '<div class="card-meta">' + (p.category ? '<span>' + esc(p.category) + '</span>' : '') + (p.date ? '<span>' + esc(PF.formatMonth(p.date)) + '</span>' : '') + '</div>' +
        '<h3 class="card-title">' + esc(p.title || 'Untitled project') + '</h3>' +
        (p.summary ? '<p class="card-text">' + esc(p.summary) + '</p>' : '') +
        (tags.length ? '<ul class="tags">' + tags.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + (p.tags.length > 4 ? '<li class="tag-more">+' + (p.tags.length - 4) + '</li>' : '') + '</ul>' : '') +
        '<div class="card-actions">' +
          (live ? '<a class="link-btn" ' + live + '>' + icon('external-link') + 'Live</a>' : '') +
          (repo ? '<a class="link-btn" ' + repo + '>' + icon('github') + 'Code</a>' : '') +
          '<span class="card-more">Details' + icon('arrow-right') + '</span>' +
        '</div>' +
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
    grid.innerHTML = shown.length
      ? shown.map(cardHTML).join('')
      : '<div class="empty">' + icon('search') + '<p>No projects match “' + esc(ui.query) + '”.</p></div>';
    more.innerHTML = items.length > ui.shown
      ? '<button type="button" class="btn btn-ghost" id="show-more">Show more <span class="muted">(' + (items.length - ui.shown) + ')</span></button>'
      : '';
  }

  function skillsHTML() {
    const showLevels = data.settings.showSkillLevels;
    return '<div class="skills-grid">' + data.skills.filter(function (c) { return c.items.some(function (i) { return i.name; }); }).map(function (c, n) {
      const items = c.items.filter(function (i) { return i.name; });
      const bars = showLevels ? items.filter(function (i) { return i.level > 0; }) : [];
      const chips = showLevels ? items.filter(function (i) { return !(i.level > 0); }) : items;
      return '<div class="card skill-card reveal" style="--d:' + n + '">' +
        '<h3>' + esc(c.category || 'Skills') + '</h3>' +
        (bars.length ? '<ul class="skill-bars">' + bars.map(function (i) {
          return '<li><div class="skill-row"><span>' + esc(i.name) + '</span><span class="skill-pct">' + i.level + '%</span></div>' +
            '<div class="bar" role="progressbar" aria-label="' + esc(i.name) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + i.level + '"><span style="--w:' + i.level + '%"></span></div></li>';
        }).join('') + '</ul>' : '') +
        (chips.length ? '<ul class="skill-chips">' + chips.map(function (i) { return '<li>' + esc(i.name) + '</li>'; }).join('') + '</ul>' : '') +
      '</div>';
    }).join('') + '</div>';
  }

  function experienceHTML() {
    return '<ol class="timeline">' + visible(data.experience).map(function (e) {
      const org = e.org ? (e.orgUrl && linkAttrs(e.orgUrl) ? '<a ' + linkAttrs(e.orgUrl) + '>' + esc(e.org) + '</a>' : esc(e.org)) : '';
      const meta = [org, e.location ? esc(e.location) : ''].filter(Boolean).join(' <span aria-hidden="true">·</span> ');
      const icn = e.type === 'education' ? 'award' : (e.type === 'work' ? 'briefcase' : 'star');
      return '<li class="tl-item reveal">' +
        '<span class="tl-dot">' + icon(icn) + '</span>' +
        '<div class="card tl-card">' +
          '<div class="tl-head">' +
            '<div><h3>' + esc(e.title) + '</h3>' + (meta ? '<p class="tl-org">' + meta + '</p>' : '') + '</div>' +
            (dateRange(e) ? '<span class="tl-date">' + icon('calendar') + esc(dateRange(e)) + '</span>' : '') +
          '</div>' +
          (e.description ? '<div class="prose prose-sm">' + md(e.description) + '</div>' : '') +
        '</div>' +
      '</li>';
    }).join('') + '</ol>';
  }

  function testimonialsHTML() {
    return '<div class="testimonials">' + visible(data.testimonials).filter(function (t) { return t.quote; }).map(function (t, i) {
      return '<figure class="card quote reveal" style="--d:' + i + '">' +
        '<span class="quote-mark" aria-hidden="true">“</span>' +
        '<blockquote>' + esc(t.quote) + '</blockquote>' +
        '<figcaption>' +
          (t.avatar && safeUrl(t.avatar) ? '<img src="' + esc(safeUrl(t.avatar)) + '" alt="" loading="lazy">' : '<span class="q-avatar">' + esc(PF.initials(t.name) || '•') + '</span>') +
          '<span><strong>' + esc(t.name) + '</strong>' + (t.role ? '<small>' + esc(t.role) + '</small>' : '') + '</span>' +
        '</figcaption>' +
      '</figure>';
    }).join('') + '</div>';
  }

  function contactHTML() {
    const p = data.profile;
    const endpoint = safeUrl(data.settings.formEndpoint);
    const socials = socialsHTML('social social-lg');
    const showForm = !!(endpoint || p.email);
    return '<div class="contact-grid' + (showForm ? '' : ' no-form') + '">' +
      '<div class="contact-info reveal">' +
        (p.email
          ? '<a class="contact-email" href="mailto:' + esc(p.email) + '">' + icon('mail') + '<span>' + esc(p.email) + '</span></a>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-copy="' + esc(p.email) + '">' + icon('copy') + '<span>Copy email</span></button>'
          : '') +
        (p.location ? '<p class="contact-loc">' + icon('map-pin') + esc(p.location) + '</p>' : '') +
        (socials ? '<div class="contact-socials">' + socials + '</div>' : '') +
      '</div>' +
      (showForm
        ? '<form class="card contact-form reveal" id="contact-form" novalidate>' +
            '<div class="form-row">' +
              '<label><span>Name</span><input name="name" required autocomplete="name" placeholder="Your name"></label>' +
              '<label><span>Email</span><input type="email" name="email" required autocomplete="email" placeholder="you@example.com"></label>' +
            '</div>' +
            '<label><span>Message</span><textarea name="message" rows="5" required placeholder="Tell me about your project…"></textarea></label>' +
            '<input type="text" name="_gotcha" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">' +
            '<button class="btn btn-primary" type="submit">' + icon('send') + '<span>Send message</span></button>' +
            '<p class="form-status" role="status" aria-live="polite">' + (endpoint ? '' : 'This opens your email app with the message ready to send.') + '</p>' +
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
    return '<footer class="footer"><div class="container footer-inner">' +
      '<p>© ' + new Date().getFullYear() + ' ' + esc(p.name) + (data.meta.footerText ? ' · ' + esc(data.meta.footerText) : '') + '</p>' +
      '<div class="footer-socials">' + socialsHTML('social social-sm') + '</div>' +
      '<a class="back-top" href="#home">Back to top' + icon('arrow-up') + '</a>' +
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
    let html = navHTML(secs) + '<main id="main">' + heroHTML(secs);
    secs.forEach(function (s, i) {
      html += '<section class="section section-' + s.id + '" id="' + s.id + '"><div class="container">' +
        sectionHead(s, i + 1) + SECTION_RENDERERS[s.id](s) + '</div></section>';
    });
    html += '</main>' + footerHTML();
    if (PREVIEW) {
      html += '<div class="preview-bar" role="status">' + icon('eye') +
        '<span><strong>Preview</strong> — showing your unpublished draft. Updates live as you edit.</span>' +
        '<a href="./">Exit preview</a></div>';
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
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
      els.forEach(function (el) { io.observe(el); });
      observers.push(io);
    }

    // Scroll spy for the nav.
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
      if (t.closest('.nav-links')) closeMenu();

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

  /* ------------------------------------------------------------ Project modal */
  function openFromHash() {
    const m = location.hash.match(/^#project\/(.+)$/);
    if (m) openProject(decodeURIComponent(m[1]));
    else if (dialog.open) dialog.close();
  }

  function openProject(id) {
    if (!data) return;
    const p = data.projects.find(function (x) { return x.id === id && x.visible !== false; });
    if (!p) return;
    const live = p.liveUrl && linkAttrs(p.liveUrl);
    const repo = p.repoUrl && linkAttrs(p.repoUrl);
    const facts = [
      p.role ? ['Role', esc(p.role)] : null,
      p.date ? ['Date', esc(PF.formatMonth(p.date))] : null,
      p.category ? ['Category', esc(p.category)] : null,
      ['Status', esc(PF.STATUSES[p.status] || p.status)]
    ].filter(Boolean);
    const gallery = p.gallery.map(safeUrl).filter(Boolean);

    dialog.innerHTML =
      '<div class="modal">' +
        '<button type="button" class="icon-btn modal-close" data-close aria-label="Close">' + icon('x') + '</button>' +
        '<div class="modal-cover">' + coverHTML(p) + '</div>' +
        '<div class="modal-body">' +
          '<div class="card-badges static">' + (p.featured ? '<span class="pill pill-accent">' + icon('star') + 'Featured</span>' : '') + statusPill(p.status) + '</div>' +
          '<h2 id="modal-title">' + esc(p.title) + '</h2>' +
          (p.summary ? '<p class="modal-lead">' + esc(p.summary) + '</p>' : '') +
          '<dl class="modal-facts">' + facts.map(function (f) { return '<div><dt>' + f[0] + '</dt><dd>' + f[1] + '</dd></div>'; }).join('') + '</dl>' +
          (p.description ? '<div class="prose">' + md(p.description) + '</div>' : '') +
          (gallery.length ? '<div class="modal-gallery">' + gallery.map(function (g) {
            return '<a href="' + esc(g) + '" target="_blank" rel="noopener"><img src="' + esc(g) + '" alt="Screenshot of ' + esc(p.title) + '" loading="lazy"></a>';
          }).join('') + '</div>' : '') +
          (p.tags.length ? '<ul class="tags">' + p.tags.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') +
          ((live || repo) ? '<div class="modal-actions">' +
            (live ? '<a class="btn btn-primary" ' + live + '>' + icon('external-link') + 'Live demo</a>' : '') +
            (repo ? '<a class="btn btn-ghost" ' + repo + '>' + icon('github') + 'Source code</a>' : '') +
          '</div>' : '') +
        '</div>' +
      '</div>';
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    const close = dialog.querySelector('.modal-close');
    if (close) close.focus();
  }

  start();
})();
