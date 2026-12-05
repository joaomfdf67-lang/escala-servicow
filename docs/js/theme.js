(() => {
  const key = "escala_tema";
  let preference = "auto";
  try {
    const saved = localStorage.getItem(key);
    preference = saved === "night" ? "auto" : ["auto", "light", "dark"].includes(saved) ? saved : "auto";
  } catch {}
  const resolved = preference === "auto"
    ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
    : preference;
  document.documentElement.dataset.theme = resolved;
})();
