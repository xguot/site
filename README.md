# xguo.info

Source for [xguo.info](https://xguo.info), built with Emacs Org mode (`ox-publish`) and GNU Make.

```sh
make          # build into public/
make check    # build and validate links, anchors, and feeds
make serve    # serve public/ on localhost:8000
make cv       # compile docs/cv.tex -> static/Xiyuan_Guo_CV.pdf
make clean
```

Requires Emacs 28+ with `htmlize`. Pages live in `org/`, posts in `org/blog/`, stylesheets in `resources/style/`, and root assets in `static/`.
