;;; publish.el --- Static site builder for xguo.info -*- lexical-binding: t; -*-

(require 'cl-lib)
(require 'subr-x)

(prefer-coding-system 'utf-8)
(set-default-coding-systems 'utf-8)
(setq make-backup-files nil
      auto-save-default nil
      vc-handled-backends nil
      org-confirm-babel-evaluate nil
      python-indent-guess-indent-offset-verbose nil)

(let ((dirs (append
             (when-let ((d (getenv "EMACS_HTMLIZE_DIR"))) (list d))
             (file-expand-wildcards "/usr/share/emacs/site-lisp/elpa-src/htmlize-*")
             (file-expand-wildcards "/usr/share/emacs/site-lisp/elpa/htmlize-*")
             (file-expand-wildcards "~/.config/emacs/.local/straight/build*/htmlize")
             (file-expand-wildcards "~/.config/emacs/.local/straight/repos/htmlize")
             (file-expand-wildcards "~/.emacs.d/elpa/htmlize-*")
             (file-expand-wildcards "~/.config/emacs/elpa/htmlize-*"))))
  (dolist (d dirs)
    (when (file-directory-p d)
      (add-to-list 'load-path d))))
(unless (require 'htmlize nil t)
  (error "htmlize not found; install elpa-htmlize or set EMACS_HTMLIZE_DIR"))

(require 'org)
(require 'ox)
(require 'ox-html)
(require 'ox-publish)
(require 'org-element)
(require 'xml)

(defconst site-root
  (file-name-directory (expand-file-name (or load-file-name buffer-file-name))))
(defconst site-org-dir (expand-file-name "org/" site-root))
(defconst site-public-dir (expand-file-name "public/" site-root))
(defconst site-url "https://xguo.info")
(defconst site-title "Xiyuan (Tommy) Guo")
(defconst site-email "mhn4xq@virginia.edu")
(defconst site-default-description
  "Computer Science undergraduate at the University of Virginia studying quantum error correction, quantum LDPC decoding, and constrained optimization.")
(defconst site-generated-blog-basenames '("index.org" "archive.org" "tags.org"))

(defun site-esc (s)
  (xml-escape-string (or s "")))

(defun site-relative-to-org (filename)
  (replace-regexp-in-string
   "\\\\" "/"
   (file-relative-name (expand-file-name filename) site-org-dir)))

(defun site-relative-root (rel-org-path)
  "Return relative path prefix (\".\" or \"..\") from REL-ORG-PATH to site root."
  (let* ((dir (file-name-directory rel-org-path))
         (parts (and dir (cl-remove-if #'string-empty-p (split-string dir "/")))))
    (if (null parts)
        "."
      (mapconcat (lambda (_) "..") parts "/"))))

(defun site-canonical-url (rel-org-path)
  (let ((html-rel (concat (file-name-sans-extension rel-org-path) ".html")))
    (cond
     ((string= html-rel "index.html") (concat site-url "/"))
     ((string-suffix-p "/index.html" html-rel)
      (concat site-url "/" (string-remove-suffix "index.html" html-rel)))
     (t (concat site-url "/" html-rel)))))

(defun site-active-section (rel-org-path)
  (cond
   ((string= rel-org-path "index.org") "home")
   ((string-prefix-p "research" rel-org-path) "research")
   ((string-prefix-p "software" rel-org-path) "software")
   ((string-prefix-p "blog/" rel-org-path) "blog")
   ((string-prefix-p "about" rel-org-path) "about")
   ((string-prefix-p "cv" rel-org-path) "cv")
   (t "")))

(defun site-tag-slug (tag)
  (replace-regexp-in-string "[^a-z0-9_-]+" "-" (downcase (string-trim tag))))

(defun site-truthy-p (val)
  (and val (member (downcase val) '("t" "true" "yes"))))

(defun site-post-opening (ast)
  "Return opening prose and short code blocks, up to two paragraphs."
  (when-let* ((first (org-element-map ast 'paragraph #'identity nil t))
              (parent (org-element-property :parent first)))
    (let ((blocks (memq first (org-element-contents parent)))
          (opening "")
          (paragraphs 0))
      (catch 'done
        (dolist (block blocks)
          (let* ((type (org-element-type block))
                 (text (buffer-substring-no-properties
                        (org-element-property :begin block)
                        (org-element-property :end block))))
            (when (or (>= paragraphs 2)
                      (not (memq type '(paragraph src-block)))
                      (and (not (string-empty-p opening))
                           (> (+ (length opening) (length text)) 600))
                      (and (eq type 'src-block)
                           (> (length (split-string
                                       (org-element-property :value block) "\n" t))
                              10)))
              (throw 'done nil))
            (setq opening (concat opening text))
            (when (eq type 'paragraph) (cl-incf paragraphs)))))
      (string-trim opening))))

(defun site-opening-links (opening post-prefix slug)
  "Keep links in OPENING relative to its post when shown in a listing."
  (with-temp-buffer
    (insert (or opening ""))
    (org-mode)
    (let (edits)
      (org-element-map (org-element-parse-buffer) 'link
        (lambda (link)
          (let* ((type (org-element-property :type link))
                 (path (org-element-property :path link))
                 (raw (org-element-property :raw-link link))
                 (target
                  (cond
                   ((and (string= type "file")
                         (not (string-match-p "\\`[/~]" path)))
                    (concat "file:" post-prefix (string-remove-prefix "file:" raw)))
                   ((string= type "custom-id")
                    (concat "file:" post-prefix slug ".org::#" path))
                   ((string= type "fuzzy")
                    (concat "file:" post-prefix slug ".org::" path)))))
            (when target
              (let ((begin (org-element-property :contents-begin link))
                    (end (org-element-property :contents-end link)))
                (push (list (org-element-property :begin link)
                            (- (org-element-property :end link)
                               (org-element-property :post-blank link))
                            (org-link-make-string
                             target (when begin (buffer-substring-no-properties begin end))))
                      edits))))))
      (dolist (edit (sort edits (lambda (a b) (> (car a) (car b)))))
        (goto-char (nth 0 edit))
        (delete-region (nth 0 edit) (nth 1 edit))
        (insert (nth 2 edit))))
    (buffer-string)))

(defun site-read-org-metadata (file)
  (with-temp-buffer
    (setq default-directory (file-name-directory (expand-file-name file)))
    (insert-file-contents file)
    (org-mode)
    (let ((ast (org-element-parse-buffer))
          (kw nil))
      (org-element-map ast 'keyword
        (lambda (k)
          (push (cons (upcase (org-element-property :key k))
                      (string-trim (or (org-element-property :value k) "")))
                kw)))
      (setq kw (nreverse kw))
      (let* ((title (or (cdr (assoc "TITLE" kw)) (file-name-base file)))
             (date-raw (cdr (assoc "DATE" kw)))
             (tags (delete-dups
                    (mapcar #'site-tag-slug
                            (cl-loop for (k . v) in kw
                                     when (member k '("FILETAGS" "TAGS"))
                                     append (split-string v ":" t "[ \t]+")))))
             (description
              (or (cdr (assoc "DESCRIPTION" kw))
                  (org-element-map ast 'paragraph
                    (lambda (p)
                      (let ((txt (string-trim
                                  (replace-regexp-in-string
                                   "[ \t\n]+" " "
                                   (org-element-interpret-data
                                    (org-element-contents p))))))
                        (unless (string-empty-p txt)
                          (replace-regexp-in-string
                           "\\[\\[\\(?:[^][]+\\)\\]\\[\\([^][]+\\)\\]\\]" "\\1" txt))))
                    nil t)
                  site-default-description))
             (tm (if (and date-raw (not (string-empty-p date-raw)))
                     (org-time-string-to-time date-raw)
                   (file-attribute-modification-time (file-attributes file)))))
        (list :file file
              :slug (file-name-base file)
              :title title
              :time tm
              :date-iso (format-time-string "%Y-%m-%d" tm)
              :date-human (format-time-string "%B %-e, %Y" tm)
              :date-rfc822 (format-time-string "%a, %d %b %Y %H:%M:%S %z" tm)
              :year (format-time-string "%Y" tm)
              :description description
              :opening (when (site-is-blog-post-p (site-relative-to-org file))
                         (site-post-opening ast))
              :tags tags
              :unlisted (site-truthy-p (cdr (assoc "UNLISTED" kw)))
              :draft (site-truthy-p (cdr (assoc "DRAFT" kw))))))))

(defun site-collect-blog-posts ()
  (let* ((blog-dir (expand-file-name "blog/" site-org-dir))
         (files (and (file-directory-p blog-dir)
                     (directory-files blog-dir t "^[^.#].*\\.org$")))
         (posts nil))
    (dolist (f files)
      (unless (member (file-name-nondirectory f) site-generated-blog-basenames)
        (let ((meta (site-read-org-metadata f)))
          (unless (plist-get meta :draft)
            (push meta posts)))))
    (sort posts (lambda (a b) (time-less-p (plist-get b :time) (plist-get a :time))))))

(defun site-format-tag-links-html (tags prefix)
  (if (null tags)
      ""
    (concat "<span class=\"tag-list\">"
            (mapconcat (lambda (tag)
                         (format "<a class=\"tag\" href=\"%s/%s.html\">:%s:</a>"
                                 prefix (site-esc tag) (site-esc tag)))
                       tags " ")
            "</span>")))

(defun site-format-tag-links-org (tags prefix)
  (if (null tags) "" (format "@@html:%s@@" (site-format-tag-links-html tags prefix))))

(defun site-insert-post-entry (post post-prefix tag-prefix)
  (let ((date (plist-get post :date-iso)))
    (insert "#+begin_export html\n<article class=\"post-entry\">\n"
            (format "<h3 class=\"post-entry-title\"><a href=\"%s%s.html\">%s</a></h3>\n"
                    post-prefix (site-esc (plist-get post :slug))
                    (site-esc (plist-get post :title)))
            (format "<div class=\"post-entry-meta\"><time datetime=\"%s\">%s</time> %s</div>\n"
                    date date (site-format-tag-links-html (plist-get post :tags) tag-prefix))
            "<div class=\"post-entry-excerpt\">\n#+end_export\n\n"
            (site-opening-links (plist-get post :opening) post-prefix
                               (plist-get post :slug))
            "\n\n#+begin_export html\n</div>\n"
            (format "<p class=\"post-entry-read-more\"><a href=\"%s%s.html\" aria-label=\"Read more: %s\">Read more</a></p>\n"
                    post-prefix (site-esc (plist-get post :slug))
                    (site-esc (plist-get post :title)))
            "</article>\n#+end_export\n\n")))

(defun site-insert-outline-anchors (id)
  (insert (format "#+html: <span id=\"outline-container-%s\"><span id=\"%s\"></span><span id=\"text-%s\"></span></span>\n\n"
                  id id id)))

(defun site-generate-blog-files (posts unlisted)
  (let* ((blog-dir (expand-file-name "blog/" site-org-dir))
         (tags-dir (expand-file-name "tags/" blog-dir))
         (pub-tags-dir (expand-file-name "blog/tags/" site-public-dir))
         (tag-table (make-hash-table :test #'equal))
         (years nil))
    (make-directory tags-dir t)
    (mapc #'delete-file (directory-files tags-dir t "^[^.#].*\\.org$"))
    (when (file-directory-p pub-tags-dir)
      (mapc #'delete-file (directory-files pub-tags-dir t "^[^.#].*\\.html$")))

    (dolist (post unlisted)
      (cl-pushnew (list (plist-get post :year)) years :test #'equal)
      (dolist (tag (plist-get post :tags))
        (puthash tag nil tag-table)))
    (dolist (post posts)
      (let ((yr (plist-get post :year)))
        (setf (alist-get yr years nil nil #'equal)
              (append (alist-get yr years nil nil #'equal) (list post))))
      (dolist (tag (plist-get post :tags))
        (puthash tag (append (gethash tag tag-table) (list post)) tag-table)))

    (with-temp-file (expand-file-name "index.org" blog-dir)
      (insert "#+title: Blog\n#+setupfile: ../setup.org\n#+options: f:nil\n"
              "#+description: Essays and notes on research, computing, and life.\n\n"
              "#+begin_export html\n<header>\n"
              "<h1 class=\"title\">Blog<sup><a id=\"blog-ref\" href=\"#blog-note\" role=\"doc-noteref\" aria-label=\"A note on starting a blog\">*</a></sup></h1>\n"
              "</header>\n#+end_export\n\n")
      (if (null posts)
          (progn (site-insert-outline-anchors "posts")
                 (insert "No posts yet.\n"))
        (insert "#+html: <p class=\"blog-nav-links\"><a href=\"archive.html\">Archive</a> · <a href=\"tags.html\">Topics</a> · <a href=\"../rss.xml\">RSS</a></p>\n\n"
                "* All posts\n:PROPERTIES:\n:CUSTOM_ID: posts\n:END:\n\n")
        (dolist (post posts)
          (site-insert-post-entry post "" "tags")))
      (insert "#+begin_export html\n"
              "<aside class=\"name-note\" id=\"blog-note\" role=\"doc-footnote\">\n"
              "  <p><a href=\"#blog-ref\" role=\"doc-backlink\" aria-label=\"Back to the heading\">*</a> Who still reads blogs?</p>\n"
              "</aside>\n"
              "#+end_export\n"))

    (with-temp-file (expand-file-name "archive.org" blog-dir)
      (insert "#+title: Blog Archive\n#+setupfile: ../setup.org\n"
              "#+description: Chronological archive of blog posts by Xiyuan (Tommy) Guo.\n\n"
              "#+html: <p class=\"blog-nav-links\"><a href=\"index.html\">← Blog</a> · <a href=\"tags.html\">Topics</a> · <a href=\"../rss.xml\">RSS</a></p>\n\n")
      (unless posts (insert "No posts yet.\n\n"))
      (dolist (grp (sort years (lambda (a b) (string> (car a) (car b)))))
        (let ((yr (car grp)) (yr-posts (cdr grp)))
          (if (null yr-posts)
              (site-insert-outline-anchors (concat "year-" yr))
            (insert (format "* %s (%d)\n  :PROPERTIES:\n  :CUSTOM_ID: year-%s\n  :END:\n\n"
                            yr (length yr-posts) yr)))
          (dolist (p yr-posts)
            (insert (format "- @@html:<time class=\"archive-date\" datetime=\"%s\">%s</time>@@ [[file:%s.org][%s]] %s\n"
                            (plist-get p :date-iso) (plist-get p :date-iso)
                            (plist-get p :slug) (plist-get p :title)
                            (site-format-tag-links-org (plist-get p :tags) "tags"))))
          (insert "\n"))))

    (let ((all-tags nil))
      (maphash (lambda (k v) (push (cons k v) all-tags)) tag-table)
      (setq all-tags (sort all-tags (lambda (a b) (string< (car a) (car b)))))

      (with-temp-file (expand-file-name "tags.org" blog-dir)
        (insert "#+title: Blog Tags\n#+setupfile: ../setup.org\n"
                "#+description: Browse writing on research, computing, and life.\n\n"
                "#+html: <p class=\"blog-nav-links\"><a href=\"index.html\">← Blog</a> · <a href=\"archive.html\">Archive</a> · <a href=\"../rss.xml\">RSS</a></p>\n\n")
        (unless posts (insert "No posts yet.\n\n"))
        (when (seq-some #'cdr all-tags)
          (insert "#+begin_export html\n<div class=\"tag-cloud\">\n")
          (dolist (pair (seq-filter #'cdr all-tags))
            (insert (format "  <a class=\"tag tag-pill\" href=\"tags/%s.html\">:%s: <span class=\"tag-count\">(%d)</span></a>\n"
                            (site-esc (car pair)) (site-esc (car pair)) (length (cdr pair)))))
          (insert "</div>\n#+end_export\n\n"))
        (dolist (pair all-tags)
          (let ((tag (car pair)) (tposts (cdr pair)))
            (if (null tposts)
                (site-insert-outline-anchors (concat "tag-" tag))
              (insert (format "* :%s: (%d)\n  :PROPERTIES:\n  :CUSTOM_ID: tag-%s\n  :END:\n\n"
                              tag (length tposts) tag)))
            (dolist (p tposts)
              (insert (format "- @@html:<time class=\"archive-date\" datetime=\"%s\">%s</time>@@ [[file:%s.org][%s]]\n"
                              (plist-get p :date-iso) (plist-get p :date-iso)
                              (plist-get p :slug) (plist-get p :title))))
            (insert "\n"))))

      (dolist (pair all-tags)
        (let ((tag (car pair)) (tposts (cdr pair)))
          (with-temp-file (expand-file-name (concat tag ".org") tags-dir)
            (insert (format "#+title: Posts tagged :%s:\n#+setupfile: ../../setup.org\n#+options: f:nil\n" tag)
                    (format "#+description: Blog posts by Xiyuan (Tommy) Guo tagged with %s.\n\n" tag)
                    "#+html: <p class=\"blog-nav-links\"><a href=\"../tags.html\">← All Tags</a> · <a href=\"../index.html\">All posts</a> · <a href=\"../archive.html\">Archive</a> · <a href=\"../../rss.xml\">RSS</a></p>\n\n"
                    (format "* Posts (%d)\n  :PROPERTIES:\n  :CUSTOM_ID: tag-%s\n  :END:\n\n"
                            (length tposts) tag))
            (dolist (p tposts)
              (site-insert-post-entry p "../" "."))))))

    (with-temp-file (expand-file-name "recent-posts.inc.org" site-org-dir)
      (if (null posts)
          (site-insert-outline-anchors "blog")
        (insert "* Recent Writing\n:PROPERTIES:\n:CUSTOM_ID: blog\n:END:\n\n"))
      (dolist (p (seq-take posts 3))
        (insert (format "- @@html:<time class=\"archive-date\" datetime=\"%s\">%s</time>@@ [[file:blog/%s.org][%s]]\n"
                        (plist-get p :date-iso) (plist-get p :date-iso)
                        (plist-get p :slug) (plist-get p :title))))
      (when posts (insert "\n[[file:blog/index.org][All posts →]]\n")))))

(defun site-build-nav-html (root active)
  (let ((items `(("research" "Research" ,(concat root "/research.html")   "Quantum LDPC decoding and constrained optimization")
                 ("software" "Software" ,(concat root "/software.html")   "Open-source software and research tools")
                 ("blog"     "Blog"     ,(concat root "/blog/index.html") "Essays and notes")
                 ("about"    "About"    ,(concat root "/about.html")      "Background, talks, and contact"))))
    (concat
     "<a class=\"skip-link\" href=\"#content\">Skip to content</a>\n"
     "<nav id=\"main\" aria-label=\"Primary\">\n"
     (format "  <a class=\"logo-link\" href=\"%s/index.html\" aria-label=\"Xiyuan Guo, home\"%s><span class=\"logo\" id=\"translate\"><img src=\"%s/favicon.svg\" alt=\"\" />Xiyuan Guo</span></a>\n"
             root (if (string= active "home") " aria-current=\"page\"" "") root)
     "  <div id=\"site-links\">\n"
     (mapconcat (lambda (it)
                  (cl-destructuring-bind (k label href title) it
                    (format "  <a href=\"%s\" title=\"%s\"%s>%s</a>"
                            href (site-esc title)
                            (if (string= k active) " aria-current=\"page\" class=\"active\"" "")
                            label)))
                items "\n")
     "\n  </div>\n</nav>\n")))

(defun site-build-postamble-html (root)
  (concat
   "<div class=\"footer-row\">\n"
   "<p class=\"author\">© 2026 Xiyuan Guo</p>\n"
   "<nav class=\"footer-links\" aria-label=\"Contact and subscriptions\">"
   "<a href=\"mailto:mhn4xq@virginia.edu\">Email</a>"
   "<a href=\"https://github.com/xguot\" rel=\"noreferrer external\">GitHub</a>"
   "<a href=\"https://linkedin.com/in/xiyuan-tommy-guo\" rel=\"noreferrer external\">LinkedIn</a>"
   (format "<a href=\"%s/rss.xml\">RSS</a></nav>\n" root)
   "</div>"))

(defun site-is-blog-post-p (rel-org-path)
  (and (string-prefix-p "blog/" rel-org-path)
       (not (string-prefix-p "blog/tags/" rel-org-path))
       (not (member (file-name-nondirectory rel-org-path) site-generated-blog-basenames))))

(defun site-asset-version (path)
  "Return a content fingerprint for an asset at PATH relative to the site."
  (with-temp-buffer
    (insert-file-contents-literally (expand-file-name path site-root))
    (substring (secure-hash 'sha256 (current-buffer)) 0 12)))

(defun site-version-image-urls (root)
  "Version root image links and sources in the current HTML buffer."
  (goto-char (point-min))
  (while (re-search-forward "\\b\\(href\\|src\\)=\"\\([^\"]+\\)\"" nil t)
    (let ((attribute (match-string 1))
          (url (match-string 2))
          (begin (match-beginning 0))
          (end (match-end 0)))
      (when (and (string-prefix-p (concat root "/") url)
                 (string-match-p "\\.\\(?:gif\\|ico\\|jpe?g\\|png\\|svg\\|webp\\)\\'" url))
        (let* ((relative (string-remove-prefix (concat root "/") url))
               (source (concat "static/" relative)))
          (when (and (not (string-match-p "/" relative))
                     (file-regular-p (expand-file-name source site-root)))
            (goto-char begin)
            (delete-region begin end)
            (insert (format "%s=\"%s?v=%s\""
                            attribute url (site-asset-version source)))))))))

(defun site-build-html-head (meta rel-org-path)
  (let* ((root (site-relative-root rel-org-path))
         (home (string= rel-org-path "index.org"))
         (full-title (if home
                         "Xiyuan (Tommy) Guo · Quantum Error Correction"
                       (format "%s | %s" (plist-get meta :title) site-title)))
         (desc (or (plist-get meta :description) site-default-description))
         (canonical (site-canonical-url rel-org-path))
         (og-type (if (site-is-blog-post-p rel-org-path) "article" "website")))
    (mapconcat
     #'identity
     (delq nil
           (list
            (when (plist-get meta :unlisted) "<meta name=\"robots\" content=\"noindex\" />")
            "<meta name=\"color-scheme\" content=\"light dark\" />"
            "<meta name=\"theme-color\" content=\"#77aa99\" media=\"(prefers-color-scheme: light)\" />"
            "<meta name=\"theme-color\" content=\"#131515\" media=\"(prefers-color-scheme: dark)\" />"
            (format "<link rel=\"canonical\" href=\"%s\" />" (site-esc canonical))
            (format "<meta property=\"og:site_name\" content=\"Xiyuan Guo\" />")
            (format "<meta property=\"og:title\" content=\"%s\" />" (site-esc full-title))
            (format "<meta property=\"og:type\" content=\"%s\" />" og-type)
            (format "<meta property=\"og:url\" content=\"%s\" />" (site-esc canonical))
            "<meta property=\"og:locale\" content=\"en_US\" />"
            (format "<meta property=\"og:description\" content=\"%s\" />" (site-esc desc))
            (format "<meta property=\"og:image\" content=\"%s/social-preview.png\" />" site-url)
            "<meta property=\"og:image:width\" content=\"1200\" />"
            "<meta property=\"og:image:height\" content=\"630\" />"
            "<meta property=\"og:image:alt\" content=\"Xiyuan (Tommy) Guo · Quantum error correction and constrained optimization · University of Virginia\" />"
            "<meta name=\"twitter:card\" content=\"summary_large_image\" />"
            (format "<meta name=\"twitter:title\" content=\"%s\" />" (site-esc full-title))
            (format "<meta name=\"twitter:description\" content=\"%s\" />" (site-esc desc))
            (format "<meta name=\"twitter:image\" content=\"%s/social-preview.png\" />" site-url)
            (when home
              "<script type=\"application/ld+json\">{\"@context\":\"https://schema.org\",\"@graph\":[{\"@type\":\"WebSite\",\"name\":\"Xiyuan Guo\",\"alternateName\":[\"Xiyuan (Tommy) Guo\",\"xguo.info\"],\"url\":\"https://xguo.info/\"},{\"@type\":\"Person\",\"name\":\"Xiyuan Guo\",\"alternateName\":\"Tommy Guo\",\"url\":\"https://xguo.info/\",\"sameAs\":[\"https://github.com/xguot\",\"https://linkedin.com/in/xiyuan-tommy-guo\"]}]}</script>")
            (format "<link rel=\"icon\" type=\"image/svg+xml\" href=\"%s/favicon.svg\" />" root)
            (format "<link rel=\"alternate\" type=\"application/rss+xml\" title=\"Xiyuan (Tommy) Guo — RSS\" href=\"%s/rss.xml\" />" root)
            (format "<link rel=\"stylesheet\" href=\"%s/resources/style/org.css?v=%s\" type=\"text/css\" />"
                    root (site-asset-version "resources/style/org.css"))
            (when home
              (format "<link rel=\"stylesheet\" href=\"%s/resources/style/index.css?v=%s\" type=\"text/css\" />"
                      root (site-asset-version "resources/style/index.css")))
            (when home
              (format "<!-- A second raven perches in %s/resources/js/raven.art.js (turn off word wrap). -->" root))
            (when home
              (format "<script defer src=\"%s/resources/js/raven.js?v=%s\"></script>"
                      root (site-asset-version "resources/js/raven.js")))
            (format "<script defer src=\"%s/resources/js/photos.js?v=%s\"></script>"
                    root (site-asset-version "resources/js/photos.js"))))
     "\n")))

(defun site-build-post-byline-html (meta)
  (let* ((tags (plist-get meta :tags))
         (tags-html (if tags (concat " · " (site-format-tag-links-html tags "tags")) "")))
    (format "<div class=\"post-meta-bar\"><a class=\"back-link\" href=\"index.html\">← Blog</a> · <time datetime=\"%s\">%s</time>%s</div>"
            (plist-get meta :date-iso) (site-esc (plist-get meta :date-human)) tags-html)))

(defun site-focusable-code-block (html _backend _info)
  (replace-regexp-in-string "<pre\\b" "<pre tabindex=\"0\"" html t t))

(defun site-org-html-publish-to-html (plist filename pub-dir)
  (let* ((rel (site-relative-to-org filename))
         (root (site-relative-root rel))
         (meta (site-read-org-metadata filename))
         (merged (org-combine-plists
                  plist
                  (list :html-head (site-build-html-head meta rel)
                        :with-title (not (member rel '("index.org" "blog/index.org")))
                        :html-preamble (site-build-nav-html root (site-active-section rel))
                        :html-postamble (site-build-postamble-html root))))
         (org-export-filter-src-block-functions
          (cons #'site-focusable-code-block org-export-filter-src-block-functions))
         (org-export-filter-example-block-functions
          (cons #'site-focusable-code-block org-export-filter-example-block-functions))
         (out (org-html-publish-to-html merged filename pub-dir)))
    (when (and out (file-exists-p out))
      (with-temp-buffer
        (insert-file-contents out)
        (goto-char (point-min))
        (when (and (re-search-forward "<body\\([^>]*\\)>" nil t)
                   (not (string-match-p "id=" (match-string 1))))
          (replace-match (format "<body id=\"top\"%s%s>"
                                 (if (site-is-blog-post-p rel) " class=\"blog-post\"" "")
                                 (match-string 1)) t t))
        (when (site-is-blog-post-p rel)
          (goto-char (point-min))
          (when (re-search-forward "</header>" nil t)
            (replace-match (concat "</header>\n" (site-build-post-byline-html meta)) t t)))
        (site-version-image-urls root)
        (write-region (point-min) (point-max) out nil 'silent)))
    out))

(defun site-render-post-rss-html (file)
  (with-temp-buffer
    (setq default-directory (file-name-directory (expand-file-name file)))
    (insert-file-contents file)
    (let ((org-export-with-toc nil)
          (org-export-with-section-numbers nil)
          (org-html-with-latex 'verbatim))
      (org-export-as 'html nil nil t nil))))

(defun site-generate-rss (posts)
  (let* ((last-date (if posts
                        (plist-get (car posts) :date-rfc822)
                      (format-time-string "%a, %d %b %Y %H:%M:%S %z")))
         (rss
          (concat
           "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n"
           "<rss version=\"2.0\" xmlns:atom=\"http://www.w3.org/2005/Atom\" xmlns:content=\"http://purl.org/rss/1.0/modules/content/\">\n"
           "  <channel>\n"
           (format "    <title>%s — Blog</title>\n" (site-esc site-title))
           (format "    <link>%s/blog/</link>\n" site-url)
           (format "    <atom:link href=\"%s/rss.xml\" rel=\"self\" type=\"application/rss+xml\" />\n" site-url)
           "    <description>Notes and essays on quantum error correction, quantum LDPC decoding, constrained optimization, and scientific software.</description>\n"
           "    <language>en-us</language>\n"
           (format "    <managingEditor>%s (%s)</managingEditor>\n" site-email (site-esc site-title))
           (format "    <lastBuildDate>%s</lastBuildDate>\n" last-date)
           "    <generator>Emacs Org-mode (ox-publish)</generator>\n"
           (mapconcat
            (lambda (post)
              (let* ((url (format "%s/blog/%s.html" site-url (plist-get post :slug)))
                     (body (replace-regexp-in-string
                            "]]>" "]]]]><![CDATA[>"
                            (site-render-post-rss-html (plist-get post :file)))))
                (concat
                 "    <item>\n"
                 (format "      <title>%s</title>\n" (site-esc (plist-get post :title)))
                 (format "      <link>%s</link>\n" (site-esc url))
                 (format "      <guid isPermaLink=\"true\">%s</guid>\n" (site-esc url))
                 (format "      <pubDate>%s</pubDate>\n" (plist-get post :date-rfc822))
                 (format "      <author>%s (%s)</author>\n" site-email (site-esc site-title))
                 (mapconcat (lambda (tag) (format "      <category>%s</category>\n" (site-esc tag)))
                            (plist-get post :tags) "")
                 (format "      <description>%s</description>\n" (site-esc (plist-get post :description)))
                 (format "      <content:encoded><![CDATA[%s]]></content:encoded>\n" body)
                 "    </item>\n")))
            posts "")
           "  </channel>\n</rss>\n")))
    (make-directory (expand-file-name "blog/" site-public-dir) t)
    (with-temp-file (expand-file-name "rss.xml" site-public-dir) (insert rss))
    (with-temp-file (expand-file-name "blog/rss.xml" site-public-dir) (insert rss))))

(defun site-generate-sitemap (unlisted)
  (let* ((files (sort (directory-files-recursively site-public-dir "\\.html$") #'string<))
         (skip (cons "404.html"
                     (mapcar (lambda (p) (concat "blog/" (plist-get p :slug) ".html")) unlisted)))
         (urls nil))
    (dolist (f files)
      (let ((rel (replace-regexp-in-string "\\\\" "/" (file-relative-name f site-public-dir))))
        (unless (member rel skip)
          (push (cons (cond
                       ((string= rel "index.html") (concat site-url "/"))
                       ((string-suffix-p "/index.html" rel)
                        (concat site-url "/" (string-remove-suffix "index.html" rel)))
                       (t (concat site-url "/" rel)))
                      (format-time-string "%Y-%m-%d"
                                          (file-attribute-modification-time (file-attributes f))))
                urls))))
    (with-temp-file (expand-file-name "sitemap.xml" site-public-dir)
      (insert "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n"
              "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n")
      (dolist (u (nreverse urls))
        (insert (format "  <url><loc>%s</loc><lastmod>%s</lastmod></url>\n"
                        (site-esc (car u)) (cdr u))))
      (insert "</urlset>\n"))))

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

(setf (alist-get 'path org-html-mathjax-options)
      (list "https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js"))

(setq org-publish-project-alist
      `(("site-org"
         :base-directory ,site-org-dir
         :base-extension "org"
         :publishing-directory ,site-public-dir
         :recursive t
         :exclude "\\(?:^setup\\.org$\\|\\.inc\\.org$\\)"
         :publishing-function site-org-html-publish-to-html
         :headline-levels 4
         :section-numbers nil
         :with-toc nil
         :with-author nil
         :with-creator nil
         :with-date nil
         :with-latex mathjax
         :with-sub-superscript nil
         :with-smart-quotes t)
        ("site-resources"
         :base-directory ,(expand-file-name "resources/" site-root)
         :base-extension "css\\|woff2\\|svg\\|png\\|jpg\\|jpeg\\|webp\\|gif\\|ico\\|js\\|txt\\|webmanifest"
         :publishing-directory ,(expand-file-name "resources/" site-public-dir)
         :recursive t
         :publishing-function org-publish-attachment)
        ("site-static"
         :base-directory ,(expand-file-name "static/" site-root)
         :base-extension "pdf\\|png\\|jpg\\|jpeg\\|JPG\\|webp\\|gif\\|svg\\|ico\\|txt\\|xml"
         :publishing-directory ,site-public-dir
         :recursive nil
         :publishing-function org-publish-attachment)
        ("site" :components ("site-org" "site-resources" "site-static"))))

(defun site-publish-all ()
  (let* ((entries (site-collect-blog-posts))
         (unlisted (seq-filter (lambda (p) (plist-get p :unlisted)) entries))
         (posts (seq-difference entries unlisted)))
    (site-generate-blog-files posts unlisted)
    (org-publish "site" t)
    (site-generate-rss posts)
    (site-generate-sitemap unlisted)))

(defun site-collect-ids (html-file)
  (let ((ids (make-hash-table :test #'equal)))
    (with-temp-buffer
      (insert-file-contents html-file)
      (while (re-search-forward "\\bid=\"\\([^\"]+\\)\"" nil t)
        (puthash (match-string 1) t ids)))
    ids))

(defun site-check ()
  (let ((errs nil)
        (id-cache (make-hash-table :test #'equal))
        (html-files (directory-files-recursively site-public-dir "\\.html$")))
    (cl-flet ((fail (fmt &rest args) (push (apply #'format fmt args) errs)))
      (dolist (rel '(".nojekyll" "index.html" "research.html" "software.html"
                     "about.html" "404.html" "blog/index.html"
                     "blog/archive.html" "blog/tags.html" "rss.xml" "blog/rss.xml"
                     "sitemap.xml" "robots.txt" "Xiyuan_Guo_CV.pdf" "profile.jpg"
                     "picture.jpg" "button.jpg" "difi-demo.gif" "zsweep-demo.gif"
                     "sanjaya.png" "social-preview.png" "social-preview.svg"
                     "raven.svg" "raven-dots.svg" "resources/js/raven.js"
                     "resources/js/raven.art.js" "resources/js/photos.js"
                     "favicon.svg" "resources/style/org.css" "resources/style/index.css"
                     "resources/fonts/droid-serif.woff2"
                     "resources/fonts/droid-serif-italic.woff2"
                     "resources/fonts/droid-sans.woff2"
                     "resources/fonts/droid-sans-mono.woff2"))
        (unless (file-exists-p (expand-file-name rel site-public-dir))
          (fail "missing file: %s" rel)))

      (let ((idx (expand-file-name "index.html" site-public-dir)))
        (when (file-exists-p idx)
          (let ((ids (site-collect-ids idx)))
            (dolist (id '("top" "content" "about" "research" "projects" "blog"
                          "about-heading" "research-heading" "software-heading"))
              (unless (gethash id ids)
                (fail "missing anchor #%s in index.html" id))))))

      (dolist (f html-files)
        (puthash f (site-collect-ids f) id-cache))
      (dolist (f html-files)
        (let ((rel-src (file-relative-name f site-public-dir))
              (base (file-name-directory f)))
          (with-temp-buffer
            (insert-file-contents f)
            (while (re-search-forward "\\b\\(?:href\\|src\\)=\"\\([^\"]+\\)\"" nil t)
              (let ((url (xml-substitute-special (match-string 1))))
                (unless (or (string-empty-p url)
                            (string-match-p "\\`\\(?:https?\\|mailto\\|tel\\|data\\|javascript\\):" url))
                  (let* ((parts (split-string url "#"))
                         (p (car (split-string (car parts) "[?]")))
                         (frag (cadr parts))
                         (target (cond ((string-empty-p p) f)
                                       ((string-prefix-p "/" p)
                                        (expand-file-name (substring p 1) site-public-dir))
                                       (t (expand-file-name p base)))))
                    (when (file-directory-p target)
                      (setq target (expand-file-name "index.html" target)))
                    (if (not (file-exists-p target))
                        (fail "broken link in %s: %s" rel-src url)
                      (when (and frag (not (string-empty-p frag)) (string-suffix-p ".html" target))
                        (let ((ids (or (gethash target id-cache)
                                       (puthash target (site-collect-ids target) id-cache))))
                          (unless (gethash frag ids)
                            (fail "broken anchor in %s: %s" rel-src url))))))))))))

      (dolist (rel '("rss.xml" "blog/rss.xml" "sitemap.xml"))
        (let ((full (expand-file-name rel site-public-dir)))
          (when (file-exists-p full)
            (condition-case err
                (unless (xml-parse-file full) (fail "empty xml: %s" rel))
              (error (fail "invalid xml in %s: %s" rel (error-message-string err)))))))

      (dolist (rel '("blog/parity-polytope-admm-qldpc.html"
                     "blog/stokes-cone-projection-admm.html"))
        (let ((full (expand-file-name rel site-public-dir)))
          (when (file-exists-p full)
            (with-temp-buffer
              (insert-file-contents full)
              (unless (search-forward "mathjax@3" nil t)
                (fail "missing MathJax in %s" rel))))))
      (let ((f404 (expand-file-name "404.html" site-public-dir)))
        (when (file-exists-p f404)
          (with-temp-buffer
            (insert-file-contents f404)
            (when (search-forward "mathjax" nil t)
              (fail "unexpected MathJax in 404.html")))))
      (dolist (rel '("software.html" "blog/parity-polytope-admm-qldpc.html"
                     "blog/stokes-cone-projection-admm.html"
                     "blog/org-mode-publishing-colophon.html"))
        (let ((full (expand-file-name rel site-public-dir)))
          (when (file-exists-p full)
            (with-temp-buffer
              (insert-file-contents full)
              (unless (re-search-forward "class=\"org-\\(?:keyword\\|function-name\\|type\\|variable-name\\)\"" nil t)
                (fail "missing htmlize spans in %s" rel)))))))

    (when errs
      (dolist (e (nreverse errs))
        (message "check failed: %s" e))
      (kill-emacs 1))))

(provide 'publish)
;;; publish.el ends here
