// Run before stylesheets and the app bundle so the saved theme is present on first paint.
try {
  document.documentElement.dataset.ogmTheme = localStorage.getItem('ogm.theme') === 'light' ? 'light' : 'dark';
} catch {
  document.documentElement.dataset.ogmTheme = 'dark';
}
// The title poster is artwork for the home page, not a loading screen for other routes.
if (location.pathname !== '/' || location.hash === '#new' || location.hash === '#library') {
  document.documentElement.dataset.ogmInitialSurface = 'app';
}
