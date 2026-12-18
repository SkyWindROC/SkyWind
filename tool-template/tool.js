// Use the independent project's stable identifier for its own LocalStorage keys.
const key = 'skywind.tool.template.theme.v1';
const system = matchMedia('(prefers-color-scheme: light)');
const control = document.getElementById('theme');
let mode;

try { mode = localStorage.getItem(key); } catch { /* This session can still change themes. */ }

function applyTheme() {
  const theme = mode === 'midnight' || mode === 'daybreak' ? mode : system.matches ? 'daybreak' : 'midnight';
  document.documentElement.dataset.theme = theme;
  control.textContent = theme === 'midnight' ? '淺色外觀' : '深色外觀';
}

control.addEventListener('click', () => {
  mode = document.documentElement.dataset.theme === 'midnight' ? 'daybreak' : 'midnight';
  try { localStorage.setItem(key, mode); } catch { /* The theme remains available during this session. */ }
  applyTheme();
});
system.addEventListener('change', applyTheme);
applyTheme();
