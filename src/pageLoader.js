// Fades out the loading page shown while /print or /admin starts (src/loader.html).
export function hidePageLoader() {
  const el = document.getElementById("page-loader");
  if (!el) return;
  el.classList.add("pl-done");
  setTimeout(() => { el.remove(); document.documentElement.classList.remove("page-loading"); }, 400);
}
