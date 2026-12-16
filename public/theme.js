class ThemeManager {
  constructor() {
    this.storageKey = 'taskly-theme';
    this.init();
  }

  init() {
    const savedTheme = localStorage.getItem(this.storageKey) || 'light';
    this.applyTheme(savedTheme);

    const themeOptions = document.querySelectorAll('input[name="theme"]');
    themeOptions.forEach((option) => {
      option.checked = option.value === savedTheme;
      option.addEventListener('change', () => {
        if (!option.checked) return;
        this.setTheme(option.value);
      });
    });

    window.addEventListener('taskly:theme-change', (event) => {
      if (event.detail && event.detail.theme) {
        this.setTheme(event.detail.theme, false);
      }
    });
  }

  setTheme(theme, notify = true) {
    localStorage.setItem(this.storageKey, theme);
    this.applyTheme(theme);

    document.querySelectorAll('input[name="theme"]').forEach((opt) => {
      opt.checked = opt.value === theme;
    });

    if (notify) {
      window.dispatchEvent(new CustomEvent('taskly:theme-saved', { detail: { theme } }));
    }
  }

  applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark-mode', isDark);
    document.body.classList.toggle('dark-mode', isDark);

    const settingsPage = document.querySelector('.settings-page');
    if (settingsPage) {
      settingsPage.classList.toggle('dark-mode', isDark);
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new ThemeManager();
});