// Runs before first paint so the stored theme does not flash. Kept external so the CSP needs no inline scripts.
/* global document, matchMedia */
(function () {
  try {
    var t = localStorage.getItem('betwise.theme') || 'light';
    if (t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches))
      document.documentElement.classList.add('dark');
  } catch { /* storage unavailable: stay on the light theme */ }
})();
