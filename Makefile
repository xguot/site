EMACS  ?= emacs
PYTHON ?= python3
PORT   ?= 8000

GENERATED := org/blog/index.org org/blog/archive.org org/blog/tags.org org/recent-posts.inc.org

.PHONY: all build check serve cv clean

all: build

build:
	$(EMACS) --batch -Q -l publish.el --funcall xguo/publish-all
	@touch public/.nojekyll

check: build
	$(EMACS) --batch -Q -l publish.el --funcall xguo/check-site

serve: build
	$(PYTHON) -m http.server $(PORT) --directory public

cv:
	cd docs && pdflatex -interaction=nonstopmode cv.tex && pdflatex -interaction=nonstopmode cv.tex
	cp docs/cv.pdf static/Xiyuan_Guo_CV.pdf

clean:
	rm -rf public org/blog/tags $(GENERATED)
