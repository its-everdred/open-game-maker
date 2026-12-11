// Run before stylesheets and the app bundle so the saved theme is present on first paint.
try {
  document.documentElement.dataset.ogmTheme = localStorage.getItem('ogm.theme') === 'light' ? 'light' : 'dark';
} catch {
  document.documentElement.dataset.ogmTheme = 'dark';
}
