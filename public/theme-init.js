// Runs before first paint (plain blocking script in <head>) so dark-mode users don't see a light flash.
try {
  var t = localStorage.getItem('theme');
  if (t === 'dark' || (t !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
    document.documentElement.classList.add('dark');
  }
} catch (e) { /* storage unavailable: light */ }
