# GNU Makefile for xguo.info (Native Emacs Org-mode static site)

EMACS   ?= emacs
PYTHON  ?= python3
PORT    ?= 8000
PUBDIR  := public

GENERATED_ORG := \
	org/blog/index.org \
	org/blog/archive.org \
	org/blog/tags.org \
	org/recent-posts.inc.org

.PHONY: all build check serve clean cv help

all: build

build:
	$(EMACS) --batch -Q -l publish.el --funcall xguo/publish-all
	touch $(PUBDIR)/.nojekyll

check: build
	$(EMACS) --batch -Q -l scripts/check-site.el --funcall xguo/check-site

serve: build
	@echo "Serving $(PUBDIR)/ at http://localhost:$(PORT)/ (Ctrl-C to stop)"
	$(PYTHON) -m http.server $(PORT) --directory $(PUBDIR)

cv:
	cd docs && pdflatex -interaction=nonstopmode cv.tex && pdflatex -interaction=nonstopmode cv.tex
	cp docs/cv.pdf static/Xiyuan_Guo_CV.pdf

clean:
	rm -rf $(PUBDIR) org/blog/tags
	rm -f $(GENERATED_ORG)

help:
	@echo "Targets:"
	@echo "  make build   Publish Org files and static assets into $(PUBDIR)/"
	@echo "  make check   Build and verify all links, anchors, XML feeds, math, and syntax highlighting"
	@echo "  make serve   Build and preview locally at http://localhost:$(PORT)/"
	@echo "  make cv      Recompile docs/cv.tex and update static/Xiyuan_Guo_CV.pdf"
	@echo "  make clean   Remove generated HTML and temporary blog index files"
