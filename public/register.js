class RegisterController {
  constructor(api) {
    this.api = api;
    this.form = document.getElementById('registerForm') || document.querySelector('.auth-form');
    if (!this.form) return;

    this.fullNameInput = document.getElementById('fullName');
    this.emailInput = document.getElementById('email');
    this.passwordInput = document.getElementById('password');
    this.confirmInput = document.getElementById('confirmPassword');
    this.termsCheckbox = document.getElementById('termsCheckbox') || this.form.querySelector('input[name="terms"]');
    this.registerButton = document.getElementById('registerButton') || this.form.querySelector('.auth-submit');
    this.registerMessage = document.getElementById('registerMessage') || this.createMessageBox();

    this.init();
  }

  createMessageBox() {
    const box = document.createElement('div');
    box.className = 'auth-message';
    this.form.prepend(box);
    return box;
  }

  init() {
    this.clearMessage();
    this.form.addEventListener('submit', (e) => this.handleSubmit(e));
    [this.fullNameInput, this.emailInput, this.passwordInput, this.confirmInput].forEach((el) => {
      if (el) el.addEventListener('input', () => this.clearMessage());
    });
    if (this.termsCheckbox) {
      this.termsCheckbox.addEventListener('change', () => this.clearMessage());
    }
  }

  showMessage(message, type = 'error') {
    this.registerMessage.textContent = message;
    this.registerMessage.className = `auth-message ${type}`;
    this.registerMessage.style.display = 'block';
  }

  clearMessage() {
    this.registerMessage.textContent = '';
    this.registerMessage.className = 'auth-message';
    this.registerMessage.style.display = 'none';
  }

  validate() {
    const fullName = this.fullNameInput.value.trim();
    const email = this.emailInput.value.trim().toLowerCase();
    const password = this.passwordInput.value;
    const confirmPassword = this.confirmInput.value;

    if (!fullName || !email || !password || !confirmPassword) {
      this.showMessage('Please fill in all fields.');
      return false;
    }
    if (!this.emailInput.checkValidity()) {
      this.showMessage('Please enter a valid email address.');
      return false;
    }
    if (password.length < 8) {
      this.showMessage('Password must be at least 8 characters long.');
      return false;
    }
    if (password !== confirmPassword) {
      this.showMessage('Passwords do not match.');
      return false;
    }
    if (this.termsCheckbox && !this.termsCheckbox.checked) {
      this.showMessage('Please agree to the Terms of Service and Privacy Policy.');
      return false;
    }
    return true;
  }

  async handleSubmit(event) {
    event.preventDefault();
    this.clearMessage();
    if (!this.validate()) return;

    this.registerButton.disabled = true;
    this.registerButton.textContent = 'Creating Account...';

    try {
      const data = await this.api.register({
        fullName: this.fullNameInput.value.trim(),
        email: this.emailInput.value.trim().toLowerCase(),
        password: this.passwordInput.value,
      });

      this.api.setToken(data.token, true);
      this.showMessage('Account created successfully! Redirecting...', 'success');

      setTimeout(() => {
        window.location.href = 'dashboard.html';
      }, 700);
    } catch (error) {
      this.showMessage(error.message || 'Registration failed. Please try again.');
      this.registerButton.disabled = false;
      this.registerButton.innerHTML = 'Create Account <span>→</span>';
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new RegisterController(tasklyAPI);
});