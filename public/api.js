// ========================================
// TASKLY - API CLIENT & EVENT BUS (ES6 OOP)
// ========================================

class TasklyAPI {
  constructor() {
    this.tokenKey = 'taskly-token';
    this.baseUrl = '/api';
  }

  getToken() {
    return localStorage.getItem(this.tokenKey) || sessionStorage.getItem(this.tokenKey);
  }

  setToken(token, remember = true) {
    localStorage.removeItem(this.tokenKey);
    sessionStorage.removeItem(this.tokenKey);
    if (remember) {
      localStorage.setItem(this.tokenKey, token);
    } else {
      sessionStorage.setItem(this.tokenKey, token);
    }
  }

  clearToken() {
    localStorage.removeItem(this.tokenKey);
    sessionStorage.removeItem(this.tokenKey);
  }

  // Inter-class communication via Custom Events
  emit(eventName, detail = {}) {
    window.dispatchEvent(new CustomEvent(eventName, { detail }));
  }

  on(eventName, callback) {
    window.addEventListener(eventName, (event) => callback(event.detail));
  }

  async request(endpoint, options = {}) {
    const token = this.getToken();
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      ...options,
      headers,
    });

    const data = await response.json().catch(() => ({}));

    if (response.status === 401 && !options.skipAuthRedirect) {
      this.clearToken();
      const page = window.location.pathname.split('/').pop();
      if (page !== 'login.html' && page !== 'register.html' && page !== 'index.html' && page !== '') {
        window.location.href = 'login.html';
      }
      throw new Error(data.message || 'Session expired. Please log in again.');
    }

    if (!response.ok) {
      throw new Error(data.message || 'Request failed');
    }

    return data;
  }

  // Auth endpoints
  register(payload) {
    return this.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuthRedirect: true,
    });
  }

  login(payload) {
    return this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuthRedirect: true,
    });
  }

  getMe() {
    return this.request('/auth/me', { method: 'GET' });
  }

  updateProfile(payload) {
    return this.request('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  updatePassword(payload) {
    return this.request('/auth/password', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  // Task endpoints
  getTasks(params = {}) {
    const query = new URLSearchParams(params).toString();
    return this.request(`/tasks${query ? `?${query}` : ''}`, { method: 'GET' });
  }

  createTask(payload) {
    return this.request('/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateTask(id, payload) {
    return this.request(`/tasks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  deleteTask(id) {
    return this.request(`/tasks/${id}`, { method: 'DELETE' });
  }

  // Enforce authentication on every protected page
  async requireAuth(onSuccess) {
    if (!this.getToken()) {
      window.location.href = 'login.html';
      return null;
    }

    try {
      const { user } = await this.getMe();
      this.updateUserUI(user);
      this.bindLogoutLinks();

      if (user.preferences && user.preferences.theme) {
        this.emit('taskly:theme-change', { theme: user.preferences.theme });
      }

      this.emit('taskly:user-loaded', { user });
      if (typeof onSuccess === 'function') onSuccess(user);
      return user;
    } catch {
      this.clearToken();
      window.location.href = 'login.html';
      return null;
    }
  }

  updateUserUI(user) {
    const name = user.fullName || 'Student';
    const initial = name.trim().charAt(0).toUpperCase() || 'S';

    document.querySelectorAll('.profile-info h4, .settings-sidebar-profile strong').forEach((el) => {
      el.textContent = name;
    });
    document.querySelectorAll('.profile-avatar, .settings-avatar, .large-avatar').forEach((el) => {
      el.textContent = initial;
    });
    const greeting = document.querySelector('.top-header h1');
    if (greeting && greeting.textContent.includes('Student')) {
      greeting.textContent = `Good morning, ${name.split(' ')[0]}! 👋`;
    }
  }

  bindLogoutLinks() {
    document.querySelectorAll('.logout-link, .logout-button').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        this.clearToken();
        window.location.href = 'login.html';
      });
    });
  }
}

const tasklyAPI = new TasklyAPI();