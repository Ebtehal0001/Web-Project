class LoginController {
  constructor(api) {
    this.api = api;
    this.form = document.getElementById('loginForm') || document.querySelector('.auth-form');
    if (!this.form) return;

    this.emailInput = document.getElementById('email');
    this.passwordInput = document.getElementById('password');
    this.rememberCheckbox = document.getElementById('rememberMe') || this.form.querySelector('input[name="remember"]');
    this.loginButton = document.getElementById('loginButton') || this.form.querySelector('.auth-submit');
    this.loginMessage = document.getElementById('loginMessage') || this.createMessageBox();
    this.forgotLink = document.getElementById('forgotPasswordLink') || document.querySelector('.forgot-link');

    this.init();
  }

  createMessageBox() {
    const box = document.createElement('div');
    box.className = 'auth-message';
    this.form.prepend(box);
    return box;
  }

  init() {
    if (this.api.getToken()) {
      this.api.getMe().then(() => {
        window.location.href = 'dashboard.html';
      }).catch(() => this.api.clearToken());
    }

    this.clearMessage();
    this.form.addEventListener('submit', (e) => this.handleSubmit(e));
    this.emailInput.addEventListener('input', () => this.clearMessage());
    this.passwordInput.addEventListener('input', () => this.clearMessage());

    if (this.forgotLink) {
      this.forgotLink.addEventListener('click', (e) => {
        e.preventDefault();
        this.showMessage('Password recovery is not available yet. Please contact support.');
      });
    }
  }

  showMessage(message, type = 'error') {
    this.loginMessage.textContent = message;
    this.loginMessage.className = `auth-message ${type}`;
    this.loginMessage.style.display = 'block';
  }

  clearMessage() {
    this.loginMessage.textContent = '';
    this.loginMessage.className = 'auth-message';
    this.loginMessage.style.display = 'none';
  }

  async handleSubmit(event) {
    event.preventDefault();
    this.clearMessage();

    const email = this.emailInput.value.trim().toLowerCase();
    const password = this.passwordInput.value;

    if (!email || !password) {
      this.showMessage('Please enter your email and password.');
      return;
    }

    this.loginButton.disabled = true;
    this.loginButton.textContent = 'Signing In...';

    try {
      const data = await this.api.login({ email, password });
      const remember = this.rememberCheckbox ? this.rememberCheckbox.checked : true;
      this.api.setToken(data.token, remember);

      this.showMessage('Login successful! Redirecting to your dashboard...', 'success');
      setTimeout(() => {
        window.location.href = 'dashboard.html';
      }, 700);
    } catch (error) {
      this.showMessage(error.message || 'Incorrect email or password.');
      this.passwordInput.value = '';
      this.passwordInput.focus();
    } finally {
      this.loginButton.disabled = false;
      this.loginButton.innerHTML = 'Sign In <span>→</span>';
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new LoginController(tasklyAPI);
});