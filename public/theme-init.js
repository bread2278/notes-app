// Applies the saved color theme before the first paint, so the page never
// flashes the default theme. Loaded as a blocking <script src> in
// app/layout.tsx: a same-origin file, allowed by the CSP's script-src 'self'
// without 'unsafe-inline' or a nonce.
//
// Keep the ids in sync with lib/themes.ts.
(function () {
  var themes = ["tempered", "paper", "ink", "crimson"];
  var theme = "tempered";
  try {
    var saved = window.localStorage.getItem("theme");
    if (themes.indexOf(saved) !== -1) theme = saved;
  } catch {
    // Storage blocked (privacy settings): keep the default.
  }
  document.documentElement.setAttribute("data-theme", theme);
})();
