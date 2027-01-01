// Keep ordinary image links for browsers without dialogs and for new tabs.
(() => {
  const viewer = document.createElement("dialog");
  if (!viewer.showModal) return;

  viewer.className = "photo-viewer";
  viewer.setAttribute("aria-label", "Full photo");
  const photo = new Image();
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "×";
  close.setAttribute("aria-label", "Close photo");
  viewer.append(photo, close);
  document.body.append(viewer);
  viewer.addEventListener("click", () => viewer.close());
  viewer.addEventListener("close", () => {
    photo.removeAttribute("src");
    photo.alt = "";
  });

  const seen = new Set();
  for (const link of document.querySelectorAll(".hero-roost a[href], #content a[href]")) {
    if (seen.has(link)) continue;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || !/\.(?:jpe?g|png)$/i.test(url.pathname)) continue;
    seen.add(link);
    link.setAttribute("aria-haspopup", "dialog");
    link.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const img = link.querySelector("img");
      photo.alt = img?.alt || link.textContent.trim();
      photo.src = link.href;
      viewer.showModal();
    });
  }
})();
