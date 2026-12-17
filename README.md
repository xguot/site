# xguo.info (`xguot/site`)

Personal academic website and technical blog of **Xiyuan (Tommy) Guo**, built with plain-text [Org mode](https://orgmode.org/) and native Emacs Lisp (`ox-publish` + `ox-html`), handwritten CSS modeled on `orgmode.org`, GNU Make, GitHub Actions, and GitHub Pages.

## Structure

- `publish.el` — Native Emacs Lisp static publishing pipeline (`ox-publish`, automatic blog index, chronological archive, per-tag pages, RSS 2.0 feed, and XML sitemap).
- `org/` — Org-mode content sources:
  - `org/setup.org` — Shared Org export options.
  - `org/index.org` — Home page.
  - `org/research.org` — Research formulations, methods, and findings.
  - `org/software.org` — Open-source contributions and scientific packages.
  - `org/about.org` — Biography, coursework, talks, and site colophon.
  - `org/cv.org` — HTML Curriculum Vitae (paired with `/Xiyuan_Guo_CV.pdf`).
  - `org/blog/*.org` — Blog posts (`#+title:`, `#+date:`, `#+filetags:`, `#+description:`).
- `resources/` — Handwritten stylesheets (`org.css`, `index.css`), Droid `.woff2` web fonts, and geometric SVG tiles.
- `static/` — Root-level public static files (`/Xiyuan_Guo_CV.pdf`, images, favicons, `robots.txt`).
- `docs/` — LaTeX CV and resume sources (`cv.tex`, `resume.tex`).
- `scripts/check-site.el` — Emacs Lisp static verification suite (broken links, `#anchors`, XML well-formedness, MathJax, and `htmlize` syntax highlighting).

## Building & Previewing

Requires GNU Emacs (≥ 28) with `htmlize` (`elpa-htmlize` on Debian/Ubuntu) and GNU Make:

```sh
make build   # Publish site into public/
make check   # Build and run full link, anchor, XML, math, and syntax-highlighting checks
make serve   # Build and serve locally at http://localhost:8000/
make clean   # Remove public/ and generated blog indices
```

## Writing a Blog Post

Create `org/blog/<slug>.org`:

```org
#+title: Your Post Title
#+date: <2026-12-17 Thu>
#+filetags: :qec:optimization:
#+setupfile: ../setup.org
#+description: One-sentence summary for the index and RSS feed.
```

Run `make check` — the blog landing page (`blog/index.html`), chronological archive (`blog/archive.html`), tag pages (`blog/tags.html` and `blog/tags/<tag>.html`), home page recent-writing list, `rss.xml`, and `sitemap.xml` update automatically.

## Custom Domain Cutover (`xguo.info`) & Retiring Vercel

During migration staging, `vercel.json` sets `"git.deploymentEnabled": false` so pushes to `main` keep the existing Vercel production deployment untouched at `https://xguo.info/` while GitHub Actions deploys and tests the Org-mode replacement live at `https://xguot.github.io/site/`.

Once verified on `https://xguot.github.io/site/`:

1. Update DNS records at the domain registrar for `xguo.info` to GitHub Pages:
   - Apex `A` records (`@`): `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - Optional `AAAA` records (`@`): `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`
   - `www` `CNAME` record: `xguot.github.io.`
2. Bind the custom domain and enforce HTTPS on GitHub Pages:
   ```sh
   gh api repos/xguot/site/pages -X PUT -f cname="xguo.info" -f build_type="workflow"
   gh api repos/xguot/site/pages -X PUT -f cname="xguo.info" -f build_type="workflow" -F https_enforced=true
   ```
3. Verify `curl -sIL https://xguo.info/` shows `server: GitHub.com` and `make check` URLs return `200 OK`, then delete the Vercel project and remove `vercel.json`.
