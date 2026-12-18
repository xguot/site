# [xguo.info](https://xguo.info)

Personal website and technical blog of **Xiyuan (Tommy) Guo**, built with plain-text [Org mode](https://orgmode.org/), Emacs Lisp (`ox-publish`), handwritten CSS modeled on `orgmode.org`, and GNU Make.

## Layout

| Path | Purpose |
| :--- | :--- |
| `publish.el` | Emacs Lisp publishing pipeline, blog archive/tag generator, RSS 2.0, and sitemap |
| `org/` | Site pages (`index.org`, `research.org`, `software.org`, `about.org`, `cv.org`) and `setup.org` |
| `org/blog/` | Blog posts (`*.org`); `index.org`, `archive.org`, and `tags/` are generated at build time |
| `resources/` | Handwritten stylesheets (`org.css`, `index.css`), Droid `.woff2` fonts, and SVG tiles |
| `static/` | Root public assets (`/Xiyuan_Guo_CV.pdf`, images, favicon, `robots.txt`) |
| `docs/` | LaTeX sources for `cv.tex` and `resume.tex` |
| `scripts/check-site.el` | Static verification suite (links, `#anchors`, XML feeds, MathJax, `htmlize` spans) |

## Usage

Requires GNU Emacs (≥ 28) with `htmlize` (`elpa-htmlize` on Debian/Ubuntu) and GNU Make.

```sh
make build   # Build static site into public/
make check   # Build and verify links, anchors, XML, math, and syntax highlighting
make serve   # Preview locally at http://localhost:8000/
make cv      # Compile docs/cv.tex and update static/Xiyuan_Guo_CV.pdf
make clean   # Remove public/ and generated blog indices
```

## Writing Posts

Create `org/blog/<slug>.org` (published to `/blog/<slug>.html`):

```org
#+title: Post title
#+date: <2026-12-17 Thu>
#+setupfile: ../setup.org
#+description: One-sentence summary for listings and RSS.
#+filetags: :qec:optimization:
```

Optional file keywords:
- `#+draft: t` — exclude from publishing altogether.
- `#+unlisted: t` — publish the HTML page (`noindex`) while omitting it from listings, feeds, and `sitemap.xml`.

## Deployment

Pushes to `main` run `make check` in [`.github/workflows/pages.yml`](.github/workflows/pages.yml) and deploy `public/` to GitHub Pages at **https://xguo.info/**.
