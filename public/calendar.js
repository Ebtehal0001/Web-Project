class CalendarController {
  constructor(api) {
    this.api = api;
    this.tasks = [];
    this.calendarGrid = document.querySelector('.calendar-grid');
    this.monthTitle = document.querySelector('.calendar-toolbar h2');
    this.navButtons = document.querySelectorAll('.calendar-navigation button');
    this.currentDate = new Date();
    this.currentDate.setDate(1);
    this.init();
  }

  async init() {
    const user = await this.api.requireAuth();
    if (!user) return;

    this.addStyles();
    this.bindNavigation();
    await this.loadTasks();
  }

  async loadTasks() {
    try {
      const data = await this.api.getTasks();
      this.tasks = data.tasks || [];
      this.renderCalendar();
    } catch (err) {
      console.error('Failed to load calendar tasks:', err);
    }
  }

  toYMD(val) {
    return val ? String(val).slice(0, 10) : '';
  }

  dateToString(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  parseDate(val) {
    const ymd = this.toYMD(val);
    if (!ymd) return null;
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  formatDate(val) {
    const d = this.parseDate(val);
    return d ? d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : 'No date';
  }

  escapeHTML(val) {
    return String(val ?? '').replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]
    ));
  }

  renderCalendar() {
    if (!this.calendarGrid) return;
    const year = this.currentDate.getFullYear();
    const month = this.currentDate.getMonth();

    this.monthTitle.textContent = this.currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    this.calendarGrid.innerHTML = '';

    ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach((day) => {
      const el = document.createElement('div');
      el.className = 'calendar-weekday';
      el.textContent = day;
      this.calendarGrid.appendChild(el);
    });

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();
    const todayStr = this.dateToString(new Date());

    const makeCell = (date, outside) => {
      const dateStr = this.dateToString(date);
      const dayTasks = this.tasks.filter((t) => this.toYMD(t.dueDate) === dateStr);
      const cell = document.createElement('div');
      cell.className = `calendar-day ${outside ? 'empty-day' : ''} ${dateStr === todayStr ? 'current-day' : ''}`;

      const num = document.createElement('span');
      num.className = 'day-number';
      num.textContent = date.getDate();
      cell.appendChild(num);

      if (dateStr === todayStr) {
        const lbl = document.createElement('span');
        lbl.className = 'today-label';
        lbl.textContent = 'Today';
        cell.appendChild(lbl);
      }

      dayTasks.forEach((task) => {
        const ev = document.createElement('div');
        const p = task.smartPriority || task.priority;
        const cls =
          task.status === 'Completed' ? 'completed-event' :
          p === 'High' ? 'high-event' :
          p === 'Medium' ? 'medium-event' : 'low-event';
        ev.className = `calendar-event ${cls}`;
        ev.textContent = task.title;
        ev.addEventListener('click', (e) => {
          e.stopPropagation();
          this.openTaskDetails(task._id);
        });
        cell.appendChild(ev);
      });

      cell.addEventListener('click', () => this.openDayModal(dateStr));
      this.calendarGrid.appendChild(cell);
    };

    for (let i = firstDay - 1; i >= 0; i--) makeCell(new Date(year, month - 1, prevMonthDays - i), true);
    for (let d = 1; d <= daysInMonth; d++) makeCell(new Date(year, month, d), false);
    const remaining = (7 - ((this.calendarGrid.children.length - 7) % 7)) % 7;
    for (let d = 1; d <= remaining; d++) makeCell(new Date(year, month + 1, d), true);

    this.renderSidebar();
  }

  renderSidebar() {
    const upcomingCard = document.querySelector('.upcoming-card');
    const overview = document.querySelector('.monthly-overview');
    if (!upcomingCard || !overview) return;

    const today = this.dateToString(new Date());
    const upcoming = this.tasks
      .filter((t) => this.toYMD(t.dueDate) >= today && t.status !== 'Completed')
      .sort((a, b) => this.toYMD(a.dueDate).localeCompare(this.toYMD(b.dueDate)))
      .slice(0, 4);

    upcomingCard.querySelectorAll('.deadline-item, .calendar-empty').forEach((el) => el.remove());

    if (!upcoming.length) {
      const empty = document.createElement('p');
      empty.className = 'calendar-empty';
      empty.textContent = 'No upcoming deadlines.';
      upcomingCard.appendChild(empty);
    } else {
      upcoming.forEach((task) => {
        const date = this.parseDate(task.dueDate);
        const p = task.smartPriority || task.priority || 'Medium';
        const item = document.createElement('div');
        item.className = 'deadline-item';
        item.innerHTML = `
          <div class="deadline-date">
            <strong>${date.getDate()}</strong>
            <span>${date.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}</span>
          </div>
          <div class="deadline-info">
            <h3>${this.escapeHTML(task.title)}</h3>
            <p>${this.escapeHTML(task.category || 'General')}</p>
            <span class="priority ${p.toLowerCase()}">${this.escapeHTML(p)}</span>
          </div>
        `;
        item.addEventListener('click', () => this.openTaskDetails(task._id));
        upcomingCard.appendChild(item);
      });
    }

    const total = this.tasks.length;
    const completed = this.tasks.filter((t) => t.status === 'Completed').length;
    const overdue = this.tasks.filter((t) => t.isOverdue).length;
    const upcomingCount = this.tasks.filter((t) => this.toYMD(t.dueDate) >= today && t.status !== 'Completed').length;
    const pct = total ? Math.round((completed / total) * 100) : 0;

    const stats = overview.querySelectorAll('.overview-stat strong');
    if (stats.length >= 4) {
      stats[0].textContent = total;
      stats[1].textContent = completed;
      stats[2].textContent = upcomingCount;
      stats[3].textContent = overdue;
    }
    const fill = overview.querySelector('.monthly-progress-fill');
    const label = overview.querySelector('.monthly-progress-label');
    if (fill) fill.style.width = `${pct}%`;
    if (label) label.textContent = `${pct}% of your tasks completed`;
  }

  createModal() {
    this.closeModal();
    const overlay = document.createElement('div');
    overlay.className = 'calendar-modal-overlay';
    overlay.addEventListener('click', (e) => { if (e.target === overlay) this.closeModal(); });
    document.body.appendChild(overlay);
    return overlay;
  }

  closeModal() {
    document.querySelectorAll('.calendar-modal-overlay').forEach((m) => m.remove());
  }

  openDayModal(dateStr) {
    const dayTasks = this.tasks.filter((t) => this.toYMD(t.dueDate) === dateStr);
    const modal = this.createModal();
    modal.innerHTML = `
      <div class="calendar-modal">
        <div class="calendar-modal-header">
          <div>
            <h2>${this.formatDate(dateStr)}</h2>
            <p>${dayTasks.length} task${dayTasks.length === 1 ? '' : 's'} scheduled</p>
          </div>
          <button class="calendar-modal-close" data-close>×</button>
        </div>
        <div id="dayTaskList"></div>
        <button class="calendar-add-button" id="addTaskForDay">+ Add Task to This Day</button>
      </div>
    `;
    const list = modal.querySelector('#dayTaskList');
    if (!dayTasks.length) {
      list.innerHTML = '<div class="calendar-empty">No tasks scheduled for this day yet.</div>';
    } else {
      dayTasks.forEach((task) => {
        const item = document.createElement('div');
        item.className = 'calendar-task-item';
        item.innerHTML = `
          <div class="calendar-task-info">
            <strong>${this.escapeHTML(task.title)}</strong>
            <p>${this.escapeHTML(task.category || 'General')} · ${this.escapeHTML(task.priority)}</p>
          </div>
          <span class="calendar-task-badge">${this.escapeHTML(task.status)}</span>
        `;
        item.addEventListener('click', () => this.openTaskDetails(task._id));
        list.appendChild(item);
      });
    }
    modal.querySelector('[data-close]').addEventListener('click', () => this.closeModal());
    modal.querySelector('#addTaskForDay').addEventListener('click', () => this.openAddTaskModal(dateStr));
  }

  openAddTaskModal(dateStr) {
    const modal = this.createModal();
    modal.innerHTML = `
      <div class="calendar-modal">
        <div class="calendar-modal-header">
          <div><h2>Add New Task</h2><p>Saved directly to MongoDB.</p></div>
          <button class="calendar-modal-close" data-close>×</button>
        </div>
        <form id="calendarTaskForm">
          <div class="calendar-form-field"><label>Task Name</label><input type="text" id="calendarTaskTitle" required></div>
          <div class="calendar-form-field"><label>Category</label><input type="text" id="calendarTaskCategory" required></div>
          <div class="calendar-form-field">
            <label>Priority</label>
            <select id="calendarTaskPriority"><option value="High">High</option><option value="Medium" selected>Medium</option><option value="Low">Low</option></select>
          </div>
          <div class="calendar-form-field"><label>Due Date</label><input type="date" id="calendarTaskDate" value="${dateStr}" required></div>
          <div class="calendar-form-actions">
            <button type="button" class="calendar-cancel" data-close>Cancel</button>
            <button type="submit" class="calendar-save">Add Task</button>
          </div>
        </form>
      </div>
    `;
    modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => this.closeModal()));
    modal.querySelector('#calendarTaskForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await this.api.createTask({
        title: modal.querySelector('#calendarTaskTitle').value.trim(),
        category: modal.querySelector('#calendarTaskCategory').value.trim(),
        priority: modal.querySelector('#calendarTaskPriority').value,
        dueDate: modal.querySelector('#calendarTaskDate').value,
      });
      this.closeModal();
      await this.loadTasks();
    });
  }

  openTaskDetails(id) {
    const task = this.tasks.find((t) => t._id === id);
    if (!task) return;
    const modal = this.createModal();
    modal.innerHTML = `
      <div class="calendar-modal">
        <div class="calendar-modal-header">
          <div>
            <h2>${this.escapeHTML(task.title)}</h2>
            <p>${this.escapeHTML(task.category || 'General')} · ${this.formatDate(task.dueDate)}</p>
          </div>
          <button class="calendar-modal-close" data-close>×</button>
        </div>
        <div class="calendar-form-field">
          <label>Status</label>
          <select id="calendarTaskStatus">
            <option value="Pending">Pending</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
          </select>
        </div>
        <div class="calendar-form-field">
          <label>Notes</label>
          <textarea class="calendar-notes" id="calendarTaskNotes"></textarea>
        </div>
        <div class="calendar-form-actions">
          <button type="button" class="calendar-save" id="saveCalDetails">Save Changes</button>
        </div>
      </div>
    `;
    modal.querySelector('#calendarTaskStatus').value = task.status;
    modal.querySelector('#calendarTaskNotes').value = task.notes || '';
    modal.querySelector('[data-close]').addEventListener('click', () => this.closeModal());
    modal.querySelector('#saveCalDetails').addEventListener('click', async () => {
      await this.api.updateTask(task._id, {
        status: modal.querySelector('#calendarTaskStatus').value,
        notes: modal.querySelector('#calendarTaskNotes').value,
      });
      this.closeModal();
      await this.loadTasks();
    });
  }

  bindNavigation() {
    const addBtn = document.querySelector('.calendar-page-header .add-task-button');
    if (addBtn) {
      addBtn.addEventListener('click', () => this.openAddTaskModal(this.dateToString(new Date())));
    }
    if (this.navButtons.length >= 3) {
      this.navButtons[0].addEventListener('click', () => { this.currentDate.setMonth(this.currentDate.getMonth() - 1); this.renderCalendar(); });
      this.navButtons[1].addEventListener('click', () => { const t = new Date(); this.currentDate = new Date(t.getFullYear(), t.getMonth(), 1); this.renderCalendar(); });
      this.navButtons[2].addEventListener('click', () => { this.currentDate.setMonth(this.currentDate.getMonth() + 1); this.renderCalendar(); });
    }
  }

  addStyles() {
    if (document.getElementById('calendar-dynamic-style')) return;
    const style = document.createElement('style');
    style.id = 'calendar-dynamic-style';
    style.textContent = `
      .calendar-day, .calendar-event, .deadline-item { cursor: pointer; }
      .calendar-modal-overlay { position: fixed; inset: 0; z-index: 10000; background: rgba(25,26,42,.55); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; padding: 20px; }
      .calendar-modal { background: var(--white); color: var(--text-dark); width: 100%; max-width: 540px; max-height: 90vh; overflow-y: auto; padding: 26px; border-radius: 18px; }
      .calendar-modal-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; }
      .calendar-modal-header p { color: var(--text-light); font-size: 11px; margin-top: 4px; }
      .calendar-modal-close { width: 34px; height: 34px; border-radius: 9px; background: var(--background); color: var(--text-medium); font-size: 20px; }
      .calendar-task-item { display: flex; align-items: center; justify-content: space-between; padding: 12px; border: 1px solid var(--border); border-radius: 10px; margin-bottom: 10px; cursor: pointer; }
      .calendar-task-info strong { display: block; font-size: 12px; }
      .calendar-task-info p { font-size: 10px; color: var(--text-light); margin-top: 3px; }
      .calendar-task-badge { font-size: 10px; padding: 4px 8px; border-radius: 6px; background: var(--primary-light); color: var(--primary); }
      .calendar-empty { text-align: center; padding: 20px 10px; color: var(--text-light); font-size: 12px; }
      .calendar-add-button { width: 100%; padding: 12px; background: var(--primary); color: #fff; border-radius: 10px; font-size: 12px; font-weight: 600; margin-top: 10px; }
      .calendar-form-field { display: flex; flex-direction: column; gap: 7px; margin-bottom: 15px; }
      .calendar-form-field label { font-size: 12px; font-weight: 600; }
      .calendar-form-field input, .calendar-form-field select, .calendar-notes { width: 100%; padding: 10px; border: 1px solid var(--border); border-radius: 9px; background: var(--background); color: var(--text-dark); font-family: inherit; font-size: 12px; }
      .calendar-notes { min-height: 110px; }
      .calendar-form-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 16px; }
      .calendar-cancel { padding: 10px 16px; border-radius: 9px; background: var(--background); color: var(--text-medium); font-size: 12px; }
      .calendar-save { padding: 10px 16px; border-radius: 9px; background: var(--primary); color: #fff; font-size: 12px; font-weight: 600; }
    `;
    document.head.appendChild(style);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (document.querySelector('.calendar-grid')) {
    new CalendarController(tasklyAPI);
  }
});