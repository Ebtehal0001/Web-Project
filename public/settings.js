class SettingsController {
  constructor(api) {
    this.api = api;
    this.fullNameInput = document.getElementById('full-name');
    this.emailInput = document.getElementById('email');
    this.universityInput = document.getElementById('university');
    this.majorInput = document.getElementById('major');
    this.languageSelect = document.getElementById('language');
    this.timezoneSelect = document.getElementById('timezone');
    this.notificationInputs = document.querySelectorAll(".setting-option input[type='checkbox']");
    this.saveButtons = document.querySelectorAll('.settings-card-footer .save-button');
    this.currentPasswordInput = document.getElementById('current-password');
    this.newPasswordInput = document.getElementById('new-password');
    this.confirmPasswordInput = document.getElementById('confirm-password');

    this.init();
  }

  async init() {
    const user = await this.api.requireAuth();
    if (!user) return;

    this.populateUser(user);
    this.bindEvents();
  }

  populateUser(user) {
    if (this.fullNameInput) this.fullNameInput.value = user.fullName || '';
    if (this.emailInput) this.emailInput.value = user.email || '';
    if (this.universityInput) this.universityInput.value = user.university || '';
    if (this.majorInput) this.majorInput.value = user.major || '';

    const prefs = user.preferences || {};
    if (this.languageSelect && prefs.language) this.languageSelect.value = prefs.language;
    if (this.timezoneSelect && prefs.timezone) this.timezoneSelect.value = prefs.timezone;

    const notif = prefs.notifications || {};
    const keys = ['taskReminders', 'deadlineAlerts', 'completionUpdates'];
    this.notificationInputs.forEach((input, i) => {
      if (typeof notif[keys[i]] === 'boolean') input.checked = notif[keys[i]];
    });

    const heading = document.querySelector('.profile-edit-section h3');
    if (heading) heading.textContent = user.fullName || 'Student Name';
  }

  showFeedback(button, message, isError = false) {
    const footer = button?.closest('.settings-card-footer');
    if (!footer) return;
    let el = footer.querySelector('.settings-feedback');
    if (!el) {
      el = document.createElement('span');
      el.className = 'settings-feedback';
      el.style.cssText = 'font-size:11px;margin-right:auto;align-self:center;';
      footer.insertBefore(el, button);
    }
    el.textContent = message;
    el.style.color = isError ? '#E66B72' : '#2EAD8A';
  }

  async saveProfile() {
    const fullName = this.fullNameInput.value.trim();
    const email = this.emailInput.value.trim();
    if (!fullName || !email) {
      this.showFeedback(this.saveButtons[0], 'Please enter your name and email.', true);
      return;
    }

    try {
      const { user } = await this.api.updateProfile({
        fullName,
        email,
        university: this.universityInput?.value.trim() || '',
        major: this.majorInput?.value.trim() || '',
        preferences: {
          language: this.languageSelect?.value || 'en',
          timezone: this.timezoneSelect?.value || 'riyadh',
        },
      });
      this.api.updateUserUI(user);
      const heading = document.querySelector('.profile-edit-section h3');
      if (heading) heading.textContent = user.fullName;
      this.showFeedback(this.saveButtons[0], 'Profile saved to MongoDB ✓');
    } catch (err) {
      this.showFeedback(this.saveButtons[0], err.message || 'Could not save profile.', true);
    }
  }

  async saveNotifications() {
    try {
      await this.api.updateProfile({
        preferences: {
          notifications: {
            taskReminders: this.notificationInputs[0]?.checked ?? true,
            deadlineAlerts: this.notificationInputs[1]?.checked ?? true,
            completionUpdates: this.notificationInputs[2]?.checked ?? false,
          },
        },
      });
    } catch (err) {
      console.error('Failed to save notifications:', err);
    }
  }

  async updatePassword() {
    const currentPassword = this.currentPasswordInput.value;
    const newPassword = this.newPasswordInput.value;
    const confirmPassword = this.confirmPasswordInput.value;

    if (!currentPassword || !newPassword || !confirmPassword) {
      this.showFeedback(this.saveButtons[1], 'Please fill in all password fields.', true);
      return;
    }
    if (newPassword.length < 8) {
      this.showFeedback(this.saveButtons[1], 'New password must be at least 8 characters.', true);
      return;
    }
    if (newPassword !== confirmPassword) {
      this.showFeedback(this.saveButtons[1], 'New passwords do not match.', true);
      return;
    }

    try {
      await this.api.updatePassword({ currentPassword, newPassword });
      this.currentPasswordInput.value = '';
      this.newPasswordInput.value = '';
      this.confirmPasswordInput.value = '';
      this.showFeedback(this.saveButtons[1], 'Password updated successfully ✓');
    } catch (err) {
      this.showFeedback(this.saveButtons[1], err.message || 'Could not update password.', true);
    }
  }

  bindEvents() {
    if (this.saveButtons[0]) {
      this.saveButtons[0].addEventListener('click', () => this.saveProfile());
    }
    if (this.saveButtons[1]) {
      this.saveButtons[1].addEventListener('click', () => this.updatePassword());
    }
    this.notificationInputs.forEach((input) => {
      input.addEventListener('change', () => this.saveNotifications());
    });

    // Save theme to MongoDB whenever ThemeManager emits taskly:theme-saved
    this.api.on('taskly:theme-saved', ({ theme }) => {
      this.api.updateProfile({ preferences: { theme } }).catch(() => {});
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (document.querySelector('.settings-page')) {
    new SettingsController(tasklyAPI);
  }
});