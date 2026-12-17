;;; publish.el --- Native Org-mode publishing system for xguo.info -*- lexical-binding: t; -*-

;; Copyright (C) 2026 Xiyuan (Tommy) Guo
;; Author: Xiyuan (Tommy) Guo <mhn4xq@virginia.edu>
;; URL: https://xguo.info

;;; Commentary:
;; Native Org-mode (`ox-publish' + `ox-html') static site generator modeled
;; directly on https://orgmode.org/ (`~bzg/orgweb').
;;
;; Usage:
;;   emacs --batch -Q -l publish.el --funcall xguo/publish-all

;;; Code:

(require 'cl-lib)
(require 'subr-x)

;; Ensure consistent UTF-8 and clean batch execution
(prefer-coding-system 'utf-8)
(set-default-coding-systems 'utf-8)
(setq make-backup-files nil
      auto-save-default nil
      vc-handled-backends nil
      org-confirm-babel-evaluate nil
      python-indent-guess-indent-offset-verbose nil)

;; Discover `htmlize' across standard system (Debian/Ubuntu `elpa-htmlize'),
;; environment override (`EMACS_HTMLIZE_DIR'), and local user package paths.
(defun xguo/load-htmlize ()
  "Locate and load `htmlize' for CSS-based source block syntax highlighting."
  (let ((candidates
         (append
          (when-let ((env-dir (getenv "EMACS_HTMLIZE_DIR")))
            (list env-dir))
          (file-expand-wildcards "/usr/share/emacs/site-lisp/elpa-src/htmlize-*")
          (file-expand-wildcards "/usr/share/emacs/site-lisp/elpa/htmlize-*")
          (file-expand-wildcards "~/.config/emacs/.local/straight/build*/htmlize")
          (file-expand-wildcards "~/.config/emacs/.local/straight/repos/htmlize")
          (file-expand-wildcards "~/.emacs.d/elpa/htmlize-*")
          (file-expand-wildcards "~/.config/emacs/elpa/htmlize-*"))))
    (dolist (dir candidates)
      (when (file-directory-p dir)
        (add-to-list 'load-path dir))))
  (unless (require 'htmlize nil t)
    (error "Required package `htmlize' not found; install `elpa-htmlize' or set EMACS_HTMLIZE_DIR")))

(xguo/load-htmlize)

(require 'org)
(require 'ox)
(require 'ox-html)
(require 'ox-publish)
(require 'org-element)
(require 'xml)

;;; Site constants

(defconst xguo/project-root
  (file-name-directory (expand-file-name (or load-file-name buffer-file-name)))
  "Absolute path to the repository root.")

(defconst xguo/org-dir
  (expand-file-name "org/" xguo/project-root)
  "Directory containing Org source files.")

(defconst xguo/public-dir
  (expand-file-name "public/" xguo/project-root)
  "Output directory for the published static site.")

(defconst xguo/site-url "https://xguo.info"
  "Canonical base URL (without trailing slash).")

(defconst xguo/site-title "Xiyuan (Tommy) Guo"
  "Site title.")

(defconst xguo/site-author "Xiyuan (Tommy) Guo"
  "Author name.")

(defconst xguo/site-email "mhn4xq@virginia.edu"
  "Author contact email.")

(defconst xguo/default-description
  "Computer Science undergraduate at the University of Virginia studying quantum error correction, quantum LDPC decoding, and constrained optimization."
  "Default meta description.")

;;; Path and HTML helpers

(defun xguo/xml-escape (str)
  "Escape STR for safe inclusion in HTML/XML attributes and text nodes."
  (xml-escape-string (or str "")))

(defun xguo/relative-to-org (filename)
  "Return FILENAME relative to `xguo/org-dir' using forward slashes."
  (replace-regexp-in-string
   "\\\\" "/"
   (file-relative-name (expand-file-name filename) xguo/org-dir)))

(defun xguo/relative-root (rel-org-path)
  "Return relative path prefix (e.g. \".\" or \"..\") from REL-ORG-PATH to site root."
  (let* ((dir (file-name-directory rel-org-path))
         (parts (and dir
                     (cl-remove-if #'string-empty-p (split-string dir "/")))))
    (if (null parts)
        "."
      (mapconcat (lambda (_) "..") parts "/"))))

(defun xguo/canonical-url (rel-org-path)
  "Return canonical public URL for REL-ORG-PATH."
  (let ((html-rel (concat (file-name-sans-extension rel-org-path) ".html")))
    (cond
     ((string= html-rel "index.html")
      (concat xguo/site-url "/"))
     ((string-suffix-p "/index.html" html-rel)
      (concat xguo/site-url "/" (string-remove-suffix "index.html" html-rel)))
     (t
      (concat xguo/site-url "/" html-rel)))))

(defun xguo/active-section (rel-org-path)
  "Determine active navigation key for REL-ORG-PATH."
  (cond
   ((string= rel-org-path "index.org") "home")
   ((string-prefix-p "research" rel-org-path) "research")
   ((string-prefix-p "software" rel-org-path) "software")
   ((string-prefix-p "blog/" rel-org-path) "blog")
   ((string-prefix-p "about" rel-org-path) "about")
   ((string-prefix-p "cv" rel-org-path) "cv")
   (t "")))

(defun xguo/tag-slug (tag)
  "Normalize Org TAG string to a URL-safe lowercase slug."
  (let ((clean (downcase (string-trim tag))))
    (replace-regexp-in-string "[^a-z0-9_-]+" "-" clean)))

;;; Org metadata extraction

(defun xguo/read-org-metadata (file)
  "Extract keyword metadata (`TITLE', `DATE', `DESCRIPTION', `FILETAGS', `DRAFT') from FILE."
  (with-temp-buffer
    (setq default-directory (file-name-directory (expand-file-name file)))
    (insert-file-contents file)
    (org-mode)
    (let* ((ast (org-element-parse-buffer))
           (kw-alist nil))
      (org-element-map ast 'keyword
        (lambda (kw)
          (let ((key (upcase (org-element-property :key kw)))
                (val (string-trim (or (org-element-property :value kw) ""))))
            (push (cons key val) kw-alist))))
      (setq kw-alist (nreverse kw-alist))
      (let* ((title (or (cdr (assoc "TITLE" kw-alist))
                        (file-name-base file)))
             (date-raw (cdr (assoc "DATE" kw-alist)))
             (desc (cdr (assoc "DESCRIPTION" kw-alist)))
             (draft (cdr (assoc "DRAFT" kw-alist)))
             (tags-raw (cl-loop for (k . v) in kw-alist
                                when (member k '("FILETAGS" "TAGS"))
                                append (split-string v ":" t "[ \t]+")))
             (tags (delete-dups (mapcar #'xguo/tag-slug tags-raw)))
             (excerpt
              (or desc
                  (org-element-map ast 'paragraph
                    (lambda (p)
                      (let ((txt (string-trim
                                  (replace-regexp-in-string
                                   "[ \t\n]+" " "
                                   (org-element-interpret-data
                                    (org-element-contents p))))))
                        (unless (string-empty-p txt)
                          ;; Strip simple Org link markup for plain summary
                          (replace-regexp-in-string
                           "\\[\\[\\(?:[^][]+\\)\\]\\[\\([^][]+\\)\\]\\]" "\\1"
                           txt))))
                    nil t)
                  xguo/default-description))
             (time-val
              (if (and date-raw (not (string-empty-p date-raw)))
                  (org-time-string-to-time date-raw)
                (file-attribute-modification-time (file-attributes file)))))
        (list :file file
              :slug (file-name-base file)
              :title title
              :date-raw date-raw
              :time time-val
              :date-iso (format-time-string "%Y-%m-%d" time-val)
              :date-human (format-time-string "%B %-e, %Y" time-val)
              :date-rfc822 (format-time-string "%a, %d %b %Y %H:%M:%S %z" time-val)
              :year (format-time-string "%Y" time-val)
              :description excerpt
              :tags tags
              :unlisted (member (downcase (or (cdr (assoc "UNLISTED" kw-alist)) ""))
                                '("t" "true" "yes"))
              :draft (and draft (member (downcase draft) '("t" "true" "yes"))))))))

;;; Blog post collection & automatic index/archive/tag generation

(defconst xguo/generated-blog-basenames
  '("index.org" "archive.org" "tags.org")
  "Generated Org files inside `org/blog/' excluded from post discovery.")

(defun xguo/collect-blog-posts ()
  "Collect and sort all non-draft blog posts in `org/blog/'."
  (let* ((blog-dir (expand-file-name "blog/" xguo/org-dir))
         (files (when (file-directory-p blog-dir)
                  (directory-files blog-dir t "^[^.#].*\\.org$")))
         (posts nil))
    (dolist (file files)
      (unless (member (file-name-nondirectory file) xguo/generated-blog-basenames)
        (let ((meta (xguo/read-org-metadata file)))
          (unless (plist-get meta :draft)
            (push meta posts)))))
    (sort posts
          (lambda (a b)
            (time-less-p (plist-get b :time) (plist-get a :time))))))

(defun xguo/format-tag-links-html (tags prefix)
  "Format TAGS as an HTML `<span class=\"tag-list\">' using relative path PREFIX."
  (if (null tags)
      ""
    (concat
     "<span class=\"tag-list\">"
     (mapconcat
      (lambda (tag)
        (format "<a class=\"tag\" href=\"%s/%s.html\">:%s:</a>"
                prefix (xguo/xml-escape tag) (xguo/xml-escape tag)))
      tags
      " ")
     "</span>")))

(defun xguo/format-tag-links-org (tags prefix)
  "Format TAGS as inline Org HTML tag badges using relative path PREFIX."
  (if (null tags)
      ""
    (format "@@html:%s@@" (xguo/format-tag-links-html tags prefix))))

(defun xguo/insert-post-entry (post post-prefix tag-prefix)
  "Insert a blog listing for POST with relative POST-PREFIX and TAG-PREFIX."
  (let ((date (plist-get post :date-iso)))
    (insert "#+begin_export html\n<article class=\"post-entry\">\n"
            (format "<h3 class=\"post-entry-title\"><a href=\"%s%s.html\">%s</a></h3>\n"
                    post-prefix (xguo/xml-escape (plist-get post :slug))
                    (xguo/xml-escape (plist-get post :title)))
            (format "<div class=\"post-entry-meta\"><time datetime=\"%s\">%s</time> %s</div>\n"
                    date date (xguo/format-tag-links-html (plist-get post :tags) tag-prefix))
            (format "<p class=\"post-entry-summary\">%s</p>\n"
                    (xguo/xml-escape (plist-get post :description)))
            "</article>\n#+end_export\n\n")))

(defun xguo/insert-outline-anchors (id)
  "Keep bookmarks to an omitted Org outline section with custom ID."
  (insert (format "#+html: <span id=\"outline-container-%s\"><span id=\"%s\"></span><span id=\"text-%s\"></span></span>\n\n"
                  id id id)))

(defun xguo/generate-blog-files (posts unlisted)
  "Generate `blog/index.org', `blog/archive.org', `blog/tags.org', `blog/tags/*.org', and `recent-posts.inc.org' from POSTS."
  (let* ((blog-dir (expand-file-name "blog/" xguo/org-dir))
         (tags-dir (expand-file-name "tags/" blog-dir))
         (tag-table (make-hash-table :test #'equal))
         (years-alist nil))
    (make-directory tags-dir t)
    ;; Remove stale generated per-tag .org and .html files
    (dolist (old (directory-files tags-dir t "^[^.#].*\\.org$"))
      (delete-file old))
    (let ((pub-tags-dir (expand-file-name "blog/tags/" xguo/public-dir)))
      (when (file-directory-p pub-tags-dir)
        (dolist (old-html (directory-files pub-tags-dir t "^[^.#].*\\.html$"))
          (delete-file old-html))))

    ;; Keep the old topic URLs and archive anchors available to bookmarks.
    (dolist (post unlisted)
      (cl-pushnew (list (plist-get post :year)) years-alist :test #'equal)
      (dolist (tag (plist-get post :tags))
        (puthash tag nil tag-table)))

    ;; Group posts by tag and by year
    (dolist (post posts)
      (let ((yr (plist-get post :year)))
        (setf (alist-get yr years-alist nil nil #'equal)
              (append (alist-get yr years-alist nil nil #'equal) (list post))))
      (dolist (tag (plist-get post :tags))
        (puthash tag (append (gethash tag tag-table) (list post)) tag-table)))

    ;; 1. org/blog/index.org
    (with-temp-file (expand-file-name "index.org" blog-dir)
      (insert "#+title: Blog\n"
              "#+setupfile: ../setup.org\n"
              "#+description: Notes and essays on quantum error correction, quantum LDPC decoding, constrained optimization, and scientific software.\n\n")
      (if (null posts)
          (progn
            (xguo/insert-outline-anchors "posts")
            (insert "No posts yet.\n"))
        (insert "#+html: <p class=\"blog-nav-links\"><a href=\"archive.html\">Archive</a> · <a href=\"tags.html\">Topics</a> · <a href=\"../rss.xml\">RSS</a></p>\n\n"
                "* All posts\n:PROPERTIES:\n:CUSTOM_ID: posts\n:END:\n\n")
        (dolist (post posts)
          (xguo/insert-post-entry post "" "tags"))))

    ;; 2. org/blog/archive.org
    (with-temp-file (expand-file-name "archive.org" blog-dir)
      (insert "#+title: Blog Archive\n"
              "#+setupfile: ../setup.org\n"
              "#+description: Chronological archive of blog posts by Xiyuan (Tommy) Guo.\n\n"
              "#+html: <p class=\"blog-nav-links\"><a href=\"index.html\">← Blog</a> · <a href=\"tags.html\">Topics</a> · <a href=\"../rss.xml\">RSS</a></p>\n\n")
      (unless posts (insert "No posts yet.\n\n"))
      (dolist (yr-group (sort years-alist (lambda (a b) (string> (car a) (car b)))))
        (let ((yr (car yr-group))
              (yr-posts (cdr yr-group)))
          (if (null yr-posts)
              (xguo/insert-outline-anchors (concat "year-" yr))
            (insert (format "* %s (%d)\n" yr (length yr-posts))
                  (format "  :PROPERTIES:\n  :CUSTOM_ID: year-%s\n  :END:\n\n" yr)))
          (dolist (post yr-posts)
            (insert (format "- @@html:<time class=\"archive-date\" datetime=\"%s\">%s</time>@@ [[file:%s.org][%s]] %s\n"
                            (plist-get post :date-iso)
                            (plist-get post :date-iso)
                            (plist-get post :slug)
                            (plist-get post :title)
                            (xguo/format-tag-links-org (plist-get post :tags) "tags"))))
          (insert "\n"))))

    ;; 3. org/blog/tags.org and org/blog/tags/<tag>.org
    (let ((all-tags nil))
      (maphash (lambda (k v) (push (cons k v) all-tags)) tag-table)
      (setq all-tags (sort all-tags (lambda (a b) (string< (car a) (car b)))))

      (with-temp-file (expand-file-name "tags.org" blog-dir)
        (insert "#+title: Blog Tags\n"
                "#+setupfile: ../setup.org\n"
                "#+description: Topic tags across blog posts on quantum error correction, optimization, and software.\n\n"
                "#+html: <p class=\"blog-nav-links\"><a href=\"index.html\">← Blog</a> · <a href=\"archive.html\">Archive</a> · <a href=\"../rss.xml\">RSS</a></p>\n\n")
        (unless posts (insert "No posts yet.\n\n"))
        (when (seq-some #'cdr all-tags)
          (insert "#+begin_export html\n<div class=\"tag-cloud\">\n")
          (dolist (pair (seq-filter #'cdr all-tags))
            (let ((tag (car pair))
                  (tposts (cdr pair)))
              (insert (format "  <a class=\"tag tag-pill\" href=\"tags/%s.html\">:%s: <span class=\"tag-count\">(%d)</span></a>\n"
                              (xguo/xml-escape tag)
                              (xguo/xml-escape tag)
                              (length tposts)))))
          (insert "</div>\n#+end_export\n\n"))
        (dolist (pair all-tags)
          (let ((tag (car pair))
                (tposts (cdr pair)))
            (if (null tposts)
                (xguo/insert-outline-anchors (concat "tag-" tag))
              (insert (format "* :%s: (%d)\n" tag (length tposts))
                    (format "  :PROPERTIES:\n  :CUSTOM_ID: tag-%s\n  :END:\n\n" tag)))
            (dolist (post tposts)
              (insert (format "- @@html:<time class=\"archive-date\" datetime=\"%s\">%s</time>@@ [[file:%s.org][%s]]\n"
                              (plist-get post :date-iso)
                              (plist-get post :date-iso)
                              (plist-get post :slug)
                              (plist-get post :title))))
            (insert "\n"))))

      ;; Individual tag pages: org/blog/tags/<tag>.org
      (dolist (pair all-tags)
        (let ((tag (car pair))
              (tposts (cdr pair)))
          (with-temp-file (expand-file-name (concat tag ".org") tags-dir)
            (insert (format "#+title: Posts tagged :%s:\n" tag)
                    "#+setupfile: ../../setup.org\n"
                    (format "#+description: Blog posts by Xiyuan (Tommy) Guo tagged with %s.\n\n" tag)
                    "#+html: <p class=\"blog-nav-links\"><a href=\"../tags.html\">← All Tags</a> · <a href=\"../index.html\">All posts</a> · <a href=\"../archive.html\">Archive</a> · <a href=\"../../rss.xml\">RSS</a></p>\n\n"
                    (format "* Posts (%d)\n" (length tposts))
                    "  :PROPERTIES:\n"
                    (format "  :CUSTOM_ID: tag-%s\n" tag)
                    "  :END:\n\n")
            (dolist (post tposts)
              (xguo/insert-post-entry post "../" "."))))))

    ;; 4. org/recent-posts.inc.org for Home page inclusion
    (with-temp-file (expand-file-name "recent-posts.inc.org" xguo/org-dir)
      (if (null posts)
          (xguo/insert-outline-anchors "blog")
        (insert "* Recent Writing\n:PROPERTIES:\n:CUSTOM_ID: blog\n:END:\n\n"))
      (dolist (post (seq-take posts 3))
        (insert (format "- @@html:<time class=\"archive-date\" datetime=\"%s\">%s</time>@@ [[file:blog/%s.org][%s]]\n"
                        (plist-get post :date-iso)
                        (plist-get post :date-iso)
                        (plist-get post :slug)
                        (plist-get post :title))))
      (when posts (insert "\n[[file:blog/index.org][All posts →]]\n")))))

;;; Navigation preamble, head tags, post header, and postamble

(defun xguo/build-nav-html (root active-section)
  "Build `<nav id=\"main\">' HTML matching orgmode.org with ROOT prefix and ACTIVE-SECTION."
  (let ((items `(("research" "Research" ,(concat root "/research.html")   "Quantum LDPC decoding and constrained optimization")
                 ("software" "Software" ,(concat root "/software.html")   "Open-source software and research tools")
                 ("blog"     "Blog"     ,(concat root "/blog/index.html") "Notes, derivations, and technical essays")
                 ("about"    "About"    ,(concat root "/about.html")      "Background, talks, and contact"))))
    (concat
     "<a class=\"skip-link\" href=\"#content\">Skip to content</a>\n"
     "<nav id=\"main\" aria-label=\"Primary\">\n"
     (format "  <a class=\"logo-link\" href=\"%s/index.html\" aria-label=\"Xiyuan Guo, home\"%s><span class=\"logo\" id=\"translate\"><img src=\"%s/favicon.svg\" alt=\"\" />Xiyuan Guo</span></a>\n"
             root (if (string= active-section "home") " aria-current=\"page\"" "") root)
     "  <input type=\"checkbox\" id=\"hamburger\" aria-controls=\"site-links\" />\n"
     "  <label for=\"hamburger\">Menu</label>\n"
     "  <div id=\"site-links\">\n"
     (mapconcat
      (lambda (item)
        (cl-destructuring-bind (key label href title) item
          (format "  <a href=\"%s\" title=\"%s\"%s>%s</a>"
                  href
                  (xguo/xml-escape title)
                  (if (string= key active-section) " aria-current=\"page\" class=\"active\"" "")
                  label)))
      items
      "\n")
     "\n  </div>\n</nav>\n")))

(defun xguo/build-postamble-html (root)
  "Build `<div id=\"postamble\">' footer HTML matching orgmode.org with ROOT prefix."
  (concat
   "<p class=\"author\">"
   "Xiyuan (Tommy) Guo · "
   "<a href=\"mailto:mhn4xq@virginia.edu\">mhn4xq@virginia.edu</a> · "
   "<a href=\"https://github.com/xguot\" rel=\"noreferrer external\">GitHub</a> · "
   "<a href=\"https://linkedin.com/in/xiyuan-tommy-guo\" rel=\"noreferrer external\">LinkedIn</a> · "
   (format "<a href=\"%s/rss.xml\">RSS</a>" root)
   "</p>\n"
   "<p class=\"license-text\">"
   "Published with <a href=\"https://orgmode.org/\">Org mode</a> &amp; GNU Emacs"
   " &mdash; <a href=\"https://github.com/xguot/site\">source</a>"
   "</p>"))

(defun xguo/build-html-head (meta rel-org-path)
  "Build `<head>' metadata and stylesheet tags for META at REL-ORG-PATH."
  (let* ((root (xguo/relative-root rel-org-path))
         (is-home (string= rel-org-path "index.org"))
         (raw-title (plist-get meta :title))
         (full-title (if is-home
                         "Xiyuan (Tommy) Guo · Quantum Error Correction"
                       (format "%s | %s" raw-title xguo/site-title)))
         (desc (or (plist-get meta :description) xguo/default-description))
         (canonical (xguo/canonical-url rel-org-path))
         (og-type (if (and (string-prefix-p "blog/" rel-org-path)
                           (not (member (file-name-nondirectory rel-org-path)
                                        xguo/generated-blog-basenames))
                           (not (string-prefix-p "blog/tags/" rel-org-path)))
                      "article"
                    "website")))
    (mapconcat
     #'identity
     (delq nil
           (list
            (when (plist-get meta :unlisted) "<meta name=\"robots\" content=\"noindex\" />")
            "<meta name=\"theme-color\" content=\"#77aa99\" />"
            (format "<link rel=\"canonical\" href=\"%s\" />" (xguo/xml-escape canonical))
            (format "<meta property=\"og:title\" content=\"%s\" />" (xguo/xml-escape full-title))
            (format "<meta property=\"og:type\" content=\"%s\" />" og-type)
            (format "<meta property=\"og:url\" content=\"%s\" />" (xguo/xml-escape canonical))
            "<meta property=\"og:locale\" content=\"en_US\" />"
            (format "<meta property=\"og:description\" content=\"%s\" />" (xguo/xml-escape desc))
            (format "<meta property=\"og:image\" content=\"%s/social-preview.png\" />" xguo/site-url)
            "<meta property=\"og:image:width\" content=\"1200\" />"
            "<meta property=\"og:image:height\" content=\"630\" />"
            "<meta property=\"og:image:alt\" content=\"Xiyuan (Tommy) Guo · Quantum error correction and constrained optimization · University of Virginia\" />"
            "<meta name=\"twitter:card\" content=\"summary_large_image\" />"
            (format "<meta name=\"twitter:title\" content=\"%s\" />" (xguo/xml-escape full-title))
            (format "<meta name=\"twitter:description\" content=\"%s\" />" (xguo/xml-escape desc))
            (format "<meta name=\"twitter:image\" content=\"%s/social-preview.png\" />" xguo/site-url)
            (format "<link rel=\"icon\" type=\"image/svg+xml\" href=\"%s/favicon.svg\" />" root)
            (format "<link rel=\"alternate\" type=\"application/rss+xml\" title=\"Xiyuan (Tommy) Guo — RSS\" href=\"%s/rss.xml\" />" root)
            (format "<link rel=\"stylesheet\" href=\"%s/resources/style/org.css\" type=\"text/css\" />" root)
            (when is-home
              (format "<link rel=\"stylesheet\" href=\"%s/resources/style/index.css\" type=\"text/css\" />" root))))
     "\n")))

(defun xguo/is-blog-post-p (rel-org-path)
  "Return non-nil when REL-ORG-PATH is an individual blog post."
  (and (string-prefix-p "blog/" rel-org-path)
       (not (string-prefix-p "blog/tags/" rel-org-path))
       (not (member (file-name-nondirectory rel-org-path)
                    xguo/generated-blog-basenames))))

(defun xguo/build-post-byline-html (meta)
  "Build HTML metadata bar injected below `<h1 class=\"title\">' on blog posts for META."
  (let* ((date-iso (plist-get meta :date-iso))
         (date-human (plist-get meta :date-human))
         (tags (plist-get meta :tags))
         (tags-html (if tags
                        (concat " · " (xguo/format-tag-links-html tags "tags"))
                      "")))
    (format
     "<div class=\"post-meta-bar\"><a class=\"back-link\" href=\"index.html\">← Blog</a> · <time datetime=\"%s\">%s</time>%s</div>"
     date-iso (xguo/xml-escape date-human) tags-html)))

;;; Custom Org HTML publishing function

(defun xguo/focusable-code-block (html _backend _info)
  "Allow keyboard scrolling of wide code blocks in exported HTML."
  (replace-regexp-in-string "<pre\\b" "<pre tabindex=\"0\"" html t t))

(defun xguo/org-html-publish-to-html (plist filename pub-dir)
  "Publish Org FILENAME to PUB-DIR using PLIST with orgmode.org chrome and metadata."
  (let* ((rel-path (xguo/relative-to-org filename))
         (root (xguo/relative-root rel-path))
         (active (xguo/active-section rel-path))
         (meta (xguo/read-org-metadata filename))
         (custom-plist
          (org-combine-plists
           plist
           (list :html-head (xguo/build-html-head meta rel-path)
                 :with-title (not (string= rel-path "index.org"))
                 :html-preamble (xguo/build-nav-html root active)
                 :html-postamble (xguo/build-postamble-html root))))
         (org-export-filter-src-block-functions
          (cons #'xguo/focusable-code-block org-export-filter-src-block-functions))
         (org-export-filter-example-block-functions
          (cons #'xguo/focusable-code-block org-export-filter-example-block-functions))
         (outfile (org-html-publish-to-html custom-plist filename pub-dir)))
    ;; Enhance exported HTML for individual blog posts & home page body hooks
    (when (and outfile (file-exists-p outfile))
      (with-temp-buffer
        (insert-file-contents outfile)
        ;; Inject `id="top"' on <body> so `#top' links preserve existing behavior
        (goto-char (point-min))
        (when (re-search-forward "<body\\([^>]*\\)>" nil t)
          (let ((attrs (match-string 1)))
            (unless (string-match-p "id=" attrs)
              (replace-match (format "<body id=\"top\"%s>" attrs) t t))))
        ;; On individual blog posts, insert publication date & tag bar after </header>
        (when (xguo/is-blog-post-p rel-path)
          (goto-char (point-min))
          (when (re-search-forward "</header>" nil t)
            (replace-match (concat "</header>\n" (xguo/build-post-byline-html meta)) t t)))
        (write-region (point-min) (point-max) outfile nil 'silent)))
    outfile))

;;; RSS 2.0 and Sitemap XML generation

(defun xguo/render-post-rss-html (file)
  "Export Org blog post FILE body to standalone HTML fragment for RSS `<content:encoded>'."
  (with-temp-buffer
    (setq default-directory (file-name-directory (expand-file-name file)))
    (insert-file-contents file)
    (let ((org-export-with-toc nil)
          (org-export-with-section-numbers nil)
          (org-html-with-latex 'verbatim))
      (org-export-as 'html nil nil t nil))))

(defun xguo/generate-rss (posts)
  "Generate RSS 2.0 feed at `public/rss.xml' and `public/blog/rss.xml' from POSTS."
  (let* ((build-rfc822 (format-time-string "%a, %d %b %Y %H:%M:%S %z"))
         (latest-rfc822 (if posts
                            (plist-get (car posts) :date-rfc822)
                          build-rfc822))
         (rss-xml
          (concat
           "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n"
           "<rss version=\"2.0\" xmlns:atom=\"http://www.w3.org/2005/Atom\" xmlns:content=\"http://purl.org/rss/1.0/modules/content/\">\n"
           "  <channel>\n"
           (format "    <title>%s — Blog</title>\n" (xguo/xml-escape xguo/site-title))
           (format "    <link>%s/blog/</link>\n" xguo/site-url)
           (format "    <atom:link href=\"%s/rss.xml\" rel=\"self\" type=\"application/rss+xml\" />\n" xguo/site-url)
           (format "    <description>%s</description>\n"
                   (xguo/xml-escape "Notes and essays on quantum error correction, quantum LDPC decoding, constrained optimization, and scientific software."))
           "    <language>en-us</language>\n"
           (format "    <managingEditor>%s (%s)</managingEditor>\n"
                   xguo/site-email (xguo/xml-escape xguo/site-author))
           (format "    <lastBuildDate>%s</lastBuildDate>\n" latest-rfc822)
           "    <generator>Emacs Org-mode (ox-publish)</generator>\n"
           (mapconcat
            (lambda (post)
              (let* ((slug (plist-get post :slug))
                     (url (format "%s/blog/%s.html" xguo/site-url slug))
                     (body-html (xguo/render-post-rss-html (plist-get post :file)))
                     (safe-cdata (replace-regexp-in-string "]]>" "]]]]><![CDATA[>" body-html)))
                (concat
                 "    <item>\n"
                 (format "      <title>%s</title>\n" (xguo/xml-escape (plist-get post :title)))
                 (format "      <link>%s</link>\n" (xguo/xml-escape url))
                 (format "      <guid isPermaLink=\"true\">%s</guid>\n" (xguo/xml-escape url))
                 (format "      <pubDate>%s</pubDate>\n" (plist-get post :date-rfc822))
                 (format "      <author>%s (%s)</author>\n"
                         xguo/site-email (xguo/xml-escape xguo/site-author))
                 (mapconcat
                  (lambda (tag)
                    (format "      <category>%s</category>\n" (xguo/xml-escape tag)))
                  (plist-get post :tags) "")
                 (format "      <description>%s</description>\n"
                         (xguo/xml-escape (plist-get post :description)))
                 (format "      <content:encoded><![CDATA[%s]]></content:encoded>\n" safe-cdata)
                 "    </item>\n")))
            posts "")
           "  </channel>\n"
           "</rss>\n")))
    (make-directory (expand-file-name "blog/" xguo/public-dir) t)
    (with-temp-file (expand-file-name "rss.xml" xguo/public-dir)
      (insert rss-xml))
    (with-temp-file (expand-file-name "blog/rss.xml" xguo/public-dir)
      (insert rss-xml))))

(defun xguo/generate-sitemap (unlisted)
  "Generate `public/sitemap.xml' for all published HTML pages."
  (let* ((html-files
          (sort (directory-files-recursively xguo/public-dir "\\.html$") #'string<))
         (omitted (cons "404.html" (mapcar (lambda (post)
                                             (concat "blog/" (plist-get post :slug) ".html"))
                                           unlisted)))
         (urls nil))
    (dolist (file html-files)
      (let ((rel (replace-regexp-in-string
                  "\\\\" "/"
                  (file-relative-name file xguo/public-dir))))
        (unless (member rel omitted)
          (let ((loc (cond
                      ((string= rel "index.html") (concat xguo/site-url "/"))
                      ((string-suffix-p "/index.html" rel)
                       (concat xguo/site-url "/" (string-remove-suffix "index.html" rel)))
                      (t (concat xguo/site-url "/" rel))))
                (lastmod (format-time-string
                          "%Y-%m-%d"
                          (file-attribute-modification-time (file-attributes file)))))
            (push (cons loc lastmod) urls)))))
    (setq urls (nreverse urls))
    (with-temp-file (expand-file-name "sitemap.xml" xguo/public-dir)
      (insert "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n"
              "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n")
      (dolist (entry urls)
        (insert (format "  <url><loc>%s</loc><lastmod>%s</lastmod></url>\n"
                        (xguo/xml-escape (car entry))
                        (cdr entry))))
      (insert "</urlset>\n"))))

;;; Global Org HTML export configuration (matching `~bzg/orgweb/publish.sh')

(setq org-html-doctype "html5"
      org-html-html5-fancy t
      org-html-divs '((preamble "div" "preamble")
                      (content "main" "content")
                      (postamble "footer" "postamble"))
      org-html-style-default ""
      org-html-scripts ""
      org-html-head-include-default-style nil
      org-html-head-include-scripts nil
      org-html-htmlize-output-type 'css
      org-html-validation-link nil
      org-html-metadata-timestamp-format "%Y-%m-%d"
      org-publish-use-timestamps-flag nil)

;; Configure MathJax 3 cleanly (only loaded by ox-html on pages with LaTeX math)
(setf (alist-get 'path org-html-mathjax-options)
      (list "https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js"))

;;; `org-publish-project-alist' definition

(setq org-publish-project-alist
      `(("site-org"
         :base-directory ,xguo/org-dir
         :base-extension "org"
         :publishing-directory ,xguo/public-dir
         :recursive t
         :exclude "\\(?:^setup\\.org$\\|\\.inc\\.org$\\)"
         :publishing-function xguo/org-html-publish-to-html
         :headline-levels 4
         :section-numbers nil
         :with-toc nil
         :with-author nil
         :with-creator nil
         :with-date nil
         :with-latex mathjax
         :with-sub-superscript nil
         :with-smart-quotes t
         :html-doctype "html5"
         :html-html5-fancy t)

        ("site-resources"
         :base-directory ,(expand-file-name "resources/" xguo/project-root)
         :base-extension "css\\|woff2\\|svg\\|png\\|jpg\\|jpeg\\|webp\\|gif\\|ico\\|js\\|txt\\|webmanifest"
         :publishing-directory ,(expand-file-name "resources/" xguo/public-dir)
         :recursive t
         :publishing-function org-publish-attachment)

        ("site-static"
         :base-directory ,(expand-file-name "static/" xguo/project-root)
         :base-extension "pdf\\|png\\|jpg\\|jpeg\\|JPG\\|webp\\|gif\\|svg\\|ico\\|txt\\|xml"
         :publishing-directory ,xguo/public-dir
         :recursive nil
         :publishing-function org-publish-attachment)

        ("site"
         :components ("site-org" "site-resources" "site-static"))))

;;; Entry point

(defun xguo/publish-all ()
  "Generate blog indices, publish all Org & static components, and emit RSS + Sitemap."
  (message "==> Collecting blog posts...")
  (let* ((entries (xguo/collect-blog-posts))
         (unlisted (seq-filter (lambda (post) (plist-get post :unlisted)) entries))
         (posts (seq-difference entries unlisted)))
    (message "==> Generating blog index, archive, and tag pages (%d posts)..."
             (length posts))
    (xguo/generate-blog-files posts unlisted)
    (message "==> Publishing Org project to %s..." xguo/public-dir)
    (org-publish "site" t)
    (message "==> Generating RSS 2.0 feed and XML sitemap...")
    (xguo/generate-rss posts)
    (xguo/generate-sitemap unlisted)
    (message "==> Site build complete (%d blog posts)." (length posts))))

(provide 'publish)
;;; publish.el ends here
