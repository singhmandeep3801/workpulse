// Applies the saved theme before first paint (dark by default) so there is no light flash.
try {
  var p = localStorage.getItem('workpulse_theme') || 'dark';
  var dark = p === 'dark' || (p === 'system' && !window.matchMedia('(prefers-color-scheme: light)').matches);
  if (dark) document.documentElement.classList.add('dark');
} catch (e) {
  document.documentElement.classList.add('dark');
}
