class DashboardController {
  constructor(api) {
    this.api = api;
    this.tasks = [];
    this.stats = null;
    this.user = null;
    this.init();
  }

  async init() {
    this.user = await this.api.requireAuth();
    if (!this.user) return;

    this.injectStyles();
    this.bindEvents();
    await this.loadDashboard();
  }

  toYMD(dateValue) {
    if (!dateValue) return '';
    return String(dateValue).slice(0, 10);
  }

  parseDate(dateValue) {
    const ymd = this.toYMD(dateValue);
    if (!ymd) return null;
    const [year, month, day] = ymd.split('-').map(Number);
    if (!year || !month || !day) return null;
    return new Date(year, month - 1, day);
  }

  formatDate(dateValue) {
    const date = this.parseDate(dateValue);
    if (!date) return 'No due date';
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  async loadDashboard() {
    try {
      const data = await this.api.getTasks();
      this.tasks = data.tasks || [];
      this.stats = data.stats || this.computeFallbackStats();
      this.api.emit('taskly:tasks-updated', { tasks: this.tasks, stats: this.stats });
      this.renderAll();
    } catch (error) {
      console.error('Failed to load dashboard:', error);
    }
  }

  computeFallbackStats() {
    const total = this.tasks.length;
    const completed = this.tasks.filter((t) => t.status === 'Completed').length;
    const inProgress = this.tasks.filter((t) => t.status === 'In Progress').length;
    const overdue = this.tasks.filter((t) => t.isOverdue).length;
    const approaching = this.tasks.filter((t) => t.isApproaching).length;
    return {
      total,
      inProgress,
      completed,
      overdue,
      approaching,
      completionRate: total ? Math.round((completed / total) * 100) : 0,
    };
  }

  renderAll() {
    this.updateStatistics();
    this.renderTasks();
    this.updateSmartPriority();
    this.updateProgress();
    this.updateHeaderDate();
    this.renderNotifications();
  }

  updateStatistics() {
    const cards = document.querySelectorAll('.stats-grid .stat-card h2');
    const values = [
      this.stats.total,
      this.stats.inProgress,
      this.stats.completed,
      this.stats.overdue,
    ];
    cards.forEach((card, i) => {
      if (values[i] !== undefined) {
        card.textContent = String(values[i]).padStart(2, '0');
      }
    });
  }

  renderTasks() {
    const tasksCard = document.querySelector('.tasks-card');
    if (!tasksCard) return;

    tasksCard.querySelectorAll('.task-item, .dashboard-empty').forEach((el) => el.remove());

    const displayed = this.tasks.slice(0, 4);
    if (displayed.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'dashboard-empty';
      empty.textContent = 'No tasks yet. Click "+ Add New Task" to create your first task!';
      tasksCard.appendChild(empty);
      return;
    }

    displayed.forEach((task) => {
      const isCompleted = task.status === 'Completed';
      const item = document.createElement('div');
      item.className = 'task-item';

      const checkbox = document.createElement('button');
      checkbox.type = 'button';
      checkbox.className = isCompleted ? 'task-checkbox completed-check' : 'task-checkbox';
      checkbox.textContent = isCompleted ? '✓' : '';
      checkbox.dataset.id = task._id;
      checkbox.setAttribute('aria-label', isCompleted ? 'Mark as pending' : 'Mark as completed');

      const details = document.createElement('div');
      details.className = isCompleted ? 'task-details completed-task' : 'task-details';
      const titleEl = document.createElement('h3');
      titleEl.textContent = task.title;
      const catEl = document.createElement('p');
      catEl.textContent = task.category || 'General';
      details.append(titleEl, catEl);

      const meta = document.createElement('div');
      meta.className = 'task-meta';
      const priorityLabel = task.smartPriority || task.priority || 'Medium';
      const priority = document.createElement('span');
      priority.className = `priority ${priorityLabel.toLowerCase()}`;
      priority.textContent = priorityLabel;
      const dateEl = document.createElement('span');
      dateEl.className = 'task-date';
      dateEl.textContent = this.formatDate(task.dueDate);
      meta.append(priority, dateEl);

      item.append(checkbox, details, meta);
      tasksCard.appendChild(item);
    });
  }

  updateSmartPriority() {
    const titleEl = document.querySelector('.priority-message h3');
    const textEl = document.querySelector('.priority-message p');
    const summaryValues = document.querySelectorAll('.priority-summary strong');

    if (titleEl && textEl) {
      if (this.stats.overdue > 0) {
        titleEl.textContent = 'You have overdue tasks!';
        textEl.textContent = `You have ${this.stats.overdue} overdue task${this.stats.overdue === 1 ? '' : 's'}. Consider completing them soon.`;
      } else if (this.stats.approaching > 0) {
        titleEl.textContent = 'Needs your attention!';
        textEl.textContent = `You have ${this.stats.approaching} task${this.stats.approaching === 1 ? '' : 's'} with approaching deadlines.`;
      } else {
        titleEl.textContent = "You're all caught up!";
        textEl.textContent = 'You have no overdue or approaching deadlines. Keep it up!';
      }
    }

    if (summaryValues.length >= 2) {
      summaryValues[0].textContent = `${String(this.stats.approaching).padStart(2, '0')} Tasks`;
      summaryValues[1].textContent = `${String(this.stats.overdue).padStart(2, '0')} Tasks`;
    }
  }

  updateProgress() {
    const pct = this.stats.completionRate || 0;
    const progressText = document.querySelector('.progress-inner strong');
    const progressCircle = document.querySelector('.progress-circle');
    const description = document.querySelector('.progress-description');

    if (progressText) progressText.textContent = `${pct}%`;
    if (progressCircle) {
      progressCircle.style.background = `conic-gradient(var(--primary) 0% ${pct}%, var(--border) ${pct}% 100%)`;
    }
    if (description) {
      if (this.stats.total === 0) description.textContent = 'Add tasks to start tracking your progress.';
      else if (pct === 100) description.textContent = 'Amazing work! You completed all your tasks.';
      else description.textContent = `${this.stats.completed} out of ${this.stats.total} tasks completed. Keep going!`;
    }
  }

  updateHeaderDate() {
    const dateEl = document.querySelector('.header-date');
    if (dateEl) {
      dateEl.innerHTML = `<span>▦</span> ${new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}`;
    }
  }

  getNotificationTasks() {
    const prefs = (this.user && this.user.preferences && this.user.preferences.notifications) || {
      taskReminders: true,
      deadlineAlerts: true,
      completionUpdates: false,
    };

    const items = [];
    const seen = new Set();

    if (prefs.deadlineAlerts) {
      this.tasks.filter((t) => t.isOverdue || t.isApproaching).forEach((task) => {
        seen.add(task._id);
        items.push({ type: task.isOverdue ? 'overdue' : 'deadline', task });
      });
    }

    if (prefs.taskReminders) {
      this.tasks
        .filter((t) => t.status !== 'Completed' && !seen.has(t._id))
        .slice(0, 3)
        .forEach((task) => {
          seen.add(task._id);
          items.push({ type: 'reminder', task });
        });
    }

    if (prefs.completionUpdates) {
      const latestCompleted = this.tasks
        .filter((t) => t.status === 'Completed' && t.completedAt)
        .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt))[0];
      if (latestCompleted) items.push({ type: 'completed', task: latestCompleted });
    }

    return items;
  }

  renderNotifications() {
    const btn = document.querySelector('.icon-button');
    if (!btn) return;

    let panel = document.querySelector('.notification-panel');
    if (!panel) {
      panel = document.createElement('div');
      panel.className = 'notification-panel';
      if (btn.parentElement) {
        btn.parentElement.style.position = 'relative';
        btn.parentElement.appendChild(panel);
      }
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        panel.classList.toggle('show');
      });
      document.addEventListener('click', (e) => {
        if (!panel.contains(e.target) && !btn.contains(e.target)) {
          panel.classList.remove('show');
        }
      });
    }

    const notifications = this.getNotificationTasks();
    const dot = btn.querySelector('.notification-dot');
    if (dot) dot.style.display = notifications.length ? 'block' : 'none';

    panel.innerHTML = '';
    const heading = document.createElement('h3');
    heading.className = 'notification-heading';
    heading.textContent = `Notifications (${notifications.length})`;
    panel.appendChild(heading);

    if (!notifications.length) {
      const empty = document.createElement('p');
      empty.className = 'notification-empty';
      empty.textContent = "No notifications. You're all caught up!";
      panel.appendChild(empty);
      return;
    }

    notifications.forEach(({ type, task }) => {
      const item = document.createElement('div');
      item.className = 'notification-item';

      const icon = document.createElement('span');
      icon.className = `notification-icon ${type}`;
      icon.textContent = type === 'completed' ? '✓' : type === 'overdue' ? '!' : '◷';

      const info = document.createElement('div');
      info.className = 'notification-info';
      const h4 = document.createElement('h4');
      h4.textContent = task.title;
      const p = document.createElement('p');
      p.textContent =
        type === 'completed'
          ? 'Completed recently'
          : type === 'overdue'
          ? `Overdue · Due ${this.formatDate(task.dueDate)}`
          : `Due ${this.formatDate(task.dueDate)}`;

      info.append(h4, p);
      item.append(icon, info);
      panel.appendChild(item);
    });
  }

  bindEvents() {
    const addBtn = document.querySelector('.top-header .add-task-button');
    if (addBtn) {
      addBtn.addEventListener('click', () => {
        window.location.href = 'tasks.html?add=1';
      });
          this.api.on('taskly:task-created', () => this.loadDashboard());
    }

    document.querySelector('.tasks-card')?.addEventListener('click', async (event) => {
      const checkbox = event.target.closest('.task-checkbox');
      if (!checkbox) return;

      const task = this.tasks.find((t) => t._id === checkbox.dataset.id);
      if (!task) return;

      const nextStatus = task.status === 'Completed' ? 'Pending' : 'Completed';
      try {
        await this.api.updateTask(task._id, { status: nextStatus });
        await this.loadDashboard();
      } catch (err) {
        console.error('Failed to update task:', err);
      }
    });
  }

  injectStyles() {
    if (document.getElementById('dashboard-dynamic-style')) return;
    const style = document.createElement('style');
    style.id = 'dashboard-dynamic-style';
    style.textContent = `
      .dashboard-empty { padding: 25px 0; color: var(--text-light); font-size: 12px; text-align: center; }
      .task-checkbox { display: flex; align-items: center; justify-content: center; cursor: pointer; background: transparent; }
      .notification-panel { display: none; position: absolute; top: 55px; right: 0; width: 330px; max-width: calc(100vw - 30px); max-height: 400px; overflow-y: auto; background: var(--white); border: 1px solid var(--border); border-radius: 14px; padding: 18px; box-shadow: 0 10px 30px rgba(37,42,58,.12); z-index: 1000; }
      .notification-panel.show { display: block; }
      .notification-heading { font-size: 14px; font-weight: 700; margin-bottom: 12px; color: var(--text-dark); }
      .notification-item { display: flex; gap: 11px; padding: 11px 0; border-bottom: 1px solid var(--border); }
      .notification-item:last-child { border-bottom: none; }
      .notification-icon { width: 30px; height: 30px; border-radius: 9px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; background: var(--orange-light); color: var(--orange); font-size: 14px; }
      .notification-icon.overdue { background: var(--red-light); color: var(--red); }
      .notification-icon.completed { background: var(--green-light); color: var(--green); }
      .notification-info h4 { font-size: 11px; color: var(--text-dark); margin-bottom: 4px; }
      .notification-info p { font-size: 10px; color: var(--text-light); }
      .notification-empty { text-align: center; padding: 18px 5px; color: var(--text-medium); font-size: 12px; }
    `;
    document.head.appendChild(style);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (document.querySelector('.dashboard-grid')) {
    new DashboardController(tasklyAPI);
  }
});