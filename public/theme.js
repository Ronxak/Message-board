// Runs before the page is drawn: apply the saved light/dark choice (avoids a flash)
try {
  const theme = localStorage.getItem('theme');
  if (theme) document.documentElement.dataset.theme = theme;
} catch {}
