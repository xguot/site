;;; check-site.el --- Comprehensive static verification suite for xguo.info -*- lexical-binding: t; -*-

;;; Commentary:
;; Validates that the built site in `public/' has:
;;  1. All required sections, blog indices, feeds, and preserved public URLs
;;  2. All preserved anchor IDs on `index.html'
;;  3. Zero broken internal `href' / `src' file targets or `#fragment' anchors
;;  4. Strict well-formed XML in `rss.xml', `blog/rss.xml', and `sitemap.xml'
;;  5. Active MathJax LaTeX blocks and `htmlize' CSS syntax-highlighting spans

;;; Code:

(require 'cl-lib)
(require 'subr-x)
(require 'xml)

(defconst xguo-check/root
  (file-name-directory
   (directory-file-name
    (file-name-directory (expand-file-name (or load-file-name buffer-file-name)))))
  "Repository root directory.")

(defconst xguo-check/pub-dir
  (expand-file-name "public/" xguo-check/root)
  "Published output directory.")

(defvar xguo-check/errors nil
  "Accumulated validation error strings.")

(defun xguo-check/fail (fmt &rest args)
  "Record a validation error formatted with FMT and ARGS."
  (push (apply #'format fmt args) xguo-check/errors))

(defun xguo-check/collect-ids (html-file)
  "Return a hash-table of all `id=\"...\"' attributes in HTML-FILE."
  (let ((ids (make-hash-table :test #'equal)))
    (with-temp-buffer
      (insert-file-contents html-file)
      (goto-char (point-min))
      (while (re-search-forward "\\bid=\"\\([^\"]+\\)\"" nil t)
        (puthash (match-string 1) t ids)))
    ids))

(defun xguo-check/verify-required-files ()
  "Ensure all required pages, feeds, and preserved public asset URLs exist."
  (let ((required
         '(".nojekyll"
           "index.html"
           "research.html"
           "software.html"
           "about.html"
           "cv.html"
           "404.html"
           "blog/index.html"
           "blog/archive.html"
           "blog/tags.html"
           "rss.xml"
           "blog/rss.xml"
           "sitemap.xml"
           "robots.txt"
           "Xiyuan_Guo_CV.pdf"
           "profile.jpg"
           "picture.jpg"
           "winter.JPG"
           "cyberchat.jpg"
           "cyberchat-extended.jpg"
           "difi-demo.gif"
           "difi-preview.webp"
           "zsweep-demo.gif"
           "statue-demo.gif"
           "nvim-demo.png"
           "sanjaya.png"
           "aws-ai-practitioner.png"
           "aws-cloud-practitioner.png"
           "usaco-logo.png"
           "social-preview.png"
           "social-preview.svg"
           "favicon.svg"
           "resources/style/org.css"
           "resources/style/index.css"
           "resources/fonts/droid-serif.woff2"
           "resources/fonts/droid-serif-italic.woff2"
           "resources/fonts/droid-sans.woff2"
           "resources/fonts/droid-sans-mono.woff2")))
    (dolist (rel required)
      (let ((full (expand-file-name rel xguo-check/pub-dir)))
        (unless (file-exists-p full)
          (xguo-check/fail "Missing required published file: %s" rel))))))

(defun xguo-check/verify-preserved-home-anchors ()
  "Verify all legacy single-page anchor IDs still exist on `public/index.html'."
  (let ((index-file (expand-file-name "index.html" xguo-check/pub-dir)))
    (when (file-exists-p index-file)
      (let ((ids (xguo-check/collect-ids index-file))
            (expected '("top" "content" "about" "research" "experience"
                        "projects" "talks" "education" "blog"
                        "about-heading" "research-heading" "experience-heading"
                        "software-heading" "talks-heading" "background-heading")))
        (dolist (id expected)
          (unless (gethash id ids)
            (xguo-check/fail "Missing preserved anchor #%s on index.html" id)))))))

(defun xguo-check/verify-links-and-anchors ()
  "Check every local `href' and `src' across all HTML files in `public/'."
  (let ((html-files (directory-files-recursively xguo-check/pub-dir "\\.html$"))
        (id-cache (make-hash-table :test #'equal))
        (checked-count 0))
    (dolist (file html-files)
      (puthash file (xguo-check/collect-ids file) id-cache))
    (dolist (file html-files)
      (let ((rel-source (file-relative-name file xguo-check/pub-dir))
            (base-dir (file-name-directory file)))
        (with-temp-buffer
          (insert-file-contents file)
          (goto-char (point-min))
          (while (re-search-forward "\\b\\(?:href\\|src\\)=\"\\([^\"]+\\)\"" nil t)
            (let ((url (xml-substitute-special (match-string 1))))
              (unless (or (string-empty-p url)
                          (string-prefix-p "http://" url)
                          (string-prefix-p "https://" url)
                          (string-prefix-p "mailto:" url)
                          (string-prefix-p "tel:" url)
                          (string-prefix-p "data:" url)
                          (string-prefix-p "javascript:" url))
                (cl-incf checked-count)
                (let* ((parts (split-string url "#"))
                       (path-part (car parts))
                       (frag-part (cadr parts))
                       (target-file
                        (cond
                         ((string-empty-p path-part) file)
                         ((string-prefix-p "/" path-part)
                          (expand-file-name (substring path-part 1) xguo-check/pub-dir))
                         (t (expand-file-name path-part base-dir)))))
                  (when (file-directory-p target-file)
                    (setq target-file (expand-file-name "index.html" target-file)))
                  (if (not (file-exists-p target-file))
                      (xguo-check/fail "Broken local link in %s -> %s (resolved: %s)"
                                       rel-source url
                                       (file-relative-name target-file xguo-check/pub-dir))
                    (when (and frag-part
                               (not (string-empty-p frag-part))
                               (string-suffix-p ".html" target-file))
                      (let ((ids (or (gethash target-file id-cache)
                                     (puthash target-file
                                              (xguo-check/collect-ids target-file)
                                              id-cache))))
                        (unless (gethash frag-part ids)
                          (xguo-check/fail "Broken #anchor in %s -> %s (missing #%s in %s)"
                                           rel-source url frag-part
                                           (file-relative-name target-file xguo-check/pub-dir)))))))))))))
    (message "   Verified %d local links/assets across %d HTML pages."
             checked-count (length html-files))))

(defun xguo-check/verify-xml-feeds ()
  "Parse RSS feeds and sitemap with strict `xml-parse-file'."
  (dolist (rel '("rss.xml" "blog/rss.xml" "sitemap.xml"))
    (let ((full (expand-file-name rel xguo-check/pub-dir)))
      (when (file-exists-p full)
        (condition-case err
            (let ((parsed (xml-parse-file full)))
              (unless parsed
                (xguo-check/fail "Empty XML tree in %s" rel)))
          (error
           (xguo-check/fail "Invalid XML in %s: %s" rel (error-message-string err))))))))

(defun xguo-check/verify-math-and-syntax-highlighting ()
  "Verify MathJax inclusion on math pages and `htmlize' CSS classes on code pages."
  (dolist (rel '("research.html"
                 "blog/parity-polytope-admm-qldpc.html"
                 "blog/stokes-cone-projection-admm.html"))
    (let ((full (expand-file-name rel xguo-check/pub-dir)))
      (when (file-exists-p full)
        (with-temp-buffer
          (insert-file-contents full)
          (unless (search-forward "mathjax@3" nil t)
            (xguo-check/fail "Missing MathJax 3 loader in math-containing page %s" rel))))))
  ;; Non-math page should NOT load MathJax unnecessarily
  (let ((non-math (expand-file-name "404.html" xguo-check/pub-dir)))
    (when (file-exists-p non-math)
      (with-temp-buffer
        (insert-file-contents non-math)
        (when (search-forward "mathjax" nil t)
          (xguo-check/fail "Unexpected MathJax script on non-math page 404.html")))))
  ;; Code pages must contain htmlize `.org-keyword' spans
  (dolist (rel '("software.html"
                 "blog/parity-polytope-admm-qldpc.html"
                 "blog/stokes-cone-projection-admm.html"
                 "blog/org-mode-publishing-colophon.html"))
    (let ((full (expand-file-name rel xguo-check/pub-dir)))
      (when (file-exists-p full)
        (with-temp-buffer
          (insert-file-contents full)
          (unless (re-search-forward "class=\"org-\\(?:keyword\\|function-name\\|type\\|variable-name\\)\"" nil t)
            (xguo-check/fail "Missing htmlize syntax-highlighting spans in %s" rel)))))))

(defun xguo/check-site ()
  "Run all verification checks against `public/' and exit non-zero on failure."
  (setq xguo-check/errors nil)
  (message "==> Running static site verification suite on %s..." xguo-check/pub-dir)
  (xguo-check/verify-required-files)
  (xguo-check/verify-preserved-home-anchors)
  (xguo-check/verify-links-and-anchors)
  (xguo-check/verify-xml-feeds)
  (xguo-check/verify-math-and-syntax-highlighting)
  (if xguo-check/errors
      (progn
        (message "FAILED with %d error(s):" (length xguo-check/errors))
        (dolist (err (nreverse xguo-check/errors))
          (message "  [ERROR] %s" err))
        (kill-emacs 1))
    (message "==> All site checks passed (0 errors).")))

(provide 'check-site)
;;; check-site.el ends here
