# Portfolio

An editorial-style portfolio website for GitHub Pages: warm paper tones, big serif headlines, a light/dark theme and one accent color.

- **Live site:** `https://shadour.github.io/`
- **Admin panel (optional):** `https://shadour.github.io/admin.html`

No build step, no frameworks, no server. All content lives in one file: [`data/portfolio.json`](data/portfolio.json).

## The easy way: just ask Claude

Describe the change in plain words, for example:

- "Add a project called X, link https://…, tags React and Firebase"
- "Remove the Bazaar Store project" / "Hide Pulse Weather"
- "Change my role to Frontend Engineer and my email to …"
- "Make the accent color green" / "Use the dark theme by default"
- "Move Experience above Skills"

Claude edits the files and pushes them, and the site updates about a minute later.

You can also manage everything yourself in the browser with the admin panel, described below.

---

## Managing your portfolio

1. Open **`/admin.html`** on your site.
2. Edit anything from the menu: **Profile, Projects, Skills, Experience, Testimonials, Contact & social, Appearance**.
   Every change is saved as a draft in your browser automatically.
3. Click **Preview** to see your draft exactly as visitors will. It updates live while you type.
4. Click **Publish**. Your content is saved to GitHub and the live site updates in about a minute.

### What you can control

| Area | What you can do |
|---|---|
| **Projects** | Add / edit / delete (with undo), duplicate, drag to reorder, ⭐ feature (shown first), 👁 hide without deleting, cover image, gallery, tags, category filters, live & source links, status (completed / in progress / concept / archived), shareable link `#project/<id>` |
| **Profile** | Name, role, tagline, photo, bio (with simple formatting), location, résumé PDF, "available for work" badge, highlight stats |
| **Skills** | Categories with skills shown as progress bars or simple tags |
| **Experience** | Work / education timeline with dates and "currently here" |
| **Testimonials** | Quotes with name, role and photo (section is off until you turn it on) |
| **Contact & social** | Public email, contact form endpoint, social links (GitHub, LinkedIn, X, Telegram, Instagram, YouTube…) |
| **Appearance** | Accent color, default light / dark theme, section order, names & visibility, SEO title & description, footer |
| **Publish & backup** | GitHub connection, publish with a change note, change history, download / import backup, reload from GitHub, discard unpublished changes |

### First-time setup: connect GitHub (2 minutes)

Publishing uses a **fine-grained personal access token** that stays in your browser and is only sent to GitHub.

1. Go to <https://github.com/settings/personal-access-tokens/new>.
2. Name it e.g. `Portfolio admin` and choose an expiration.
3. **Repository access** → *Only select repositories* → `Shadour.github.io`.
4. **Permissions → Repository permissions → Contents** → *Read and write*.
5. Generate the token, copy it, and paste it in **Admin → Publish & backup → Connect**.

> **Is the admin page safe if it's public?** Yes. Anyone can open `admin.html`, but without your token nobody can change anything. The token only works for this one repository, and you can revoke it on GitHub at any time. Only tick "Remember the token on this device" on your own computer.

### Images and files

With GitHub connected, the **Upload** buttons commit files to `assets/uploads/`. Large photos are resized automatically before upload. You can also paste any image URL instead.

### Contact form

GitHub Pages can't send email by itself. For messages to reach your inbox, create a free form at a service like [Formspree](https://formspree.io) and paste its endpoint in **Contact & social → Contact form**. Without one, the form opens the visitor's email app, addressed to you.

---

## Hosting on GitHub Pages

In the repository: **Settings → Pages → Build and deployment → Deploy from a branch**, then choose the branch that has these files (currently `claude/busy-faraday-d0x0u8`) and the `/ (root)` folder. In the admin's GitHub connection, use the same branch.

## Running locally

Browsers block loading the JSON file straight from disk, so use a tiny local server:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000> (site) and <http://localhost:8000/admin.html> (admin).

## Project structure

```
index.html            Public portfolio (rendered from the JSON)
admin.html            Admin panel
404.html              "Page not found" page
data/portfolio.json   ALL your content — the admin edits this file
assets/
  css/style.css       Site styles (light & dark themes)
  css/admin.css       Admin styles
  js/common.js        Shared helpers (icons, markdown, data defaults)
  js/site.js          Renders the public site
  js/admin.js         Admin panel + GitHub publishing
  img/favicon.svg
  uploads/            Images & files uploaded from the admin
```

You can also edit `data/portfolio.json` by hand. The admin will pick up the changes.
