class TaskManager {
  constructor(api) {
    this.api = api;
    this.tasksPerPage = 10;
    this.currentPage = 1;
    this.tasks = [];
    this.activeDetailsTask = null;
    this.notesTimer = null;

    const params = new URLSearchParams(window.location.search);
    const filterMap = { all: 'All Tasks', 'in-progress': 'In Progress', completed: 'Completed', overdue: 'Overdue' };
    this.currentFilter = filterMap[params.get('filter')] || 'All Tasks';
    this.openAddOnLoad = params.get('add') === '1';
    this.searchText = '';

    this.tableBody = document.querySelector('.tasks-table tbody');
    this.addButton = document.querySelector('.tasks-page-header .add-task-button');
    this.searchInput = document.getElementById('taskSearch');
    this.filterButtons = document.querySelectorAll('.filter-button');

    this.init();
  }

  async init() {
    const user = await this.api.requireAuth();
    if (!user) return;

    this.addStyles();
    this.createDetailsModal();
    this.filterButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.textContent.trim() === this.currentFilter);
    });

    this.bindEvents();
    await this.loadTasks();

    if (this.openAddOnLoad) {
      this.showTaskModal();
    }
  }

  async loadTasks() {
    try {
      const data = await this.api.getTasks();
      this.tasks = data.tasks || [];
      this.renderTasks();
    } catch (error) {
      console.error('Failed to load tasks:', error);
    }
  }

  toYMD(val) {
    return val ? String(val).slice(0, 10) : '';
  }

  formatDate(dateVal) {
    const ymd = this.toYMD(dateVal);
    if (!ymd) return '-';
    const [year, month, day] = ymd.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  escapeHTML(val) {
    return String(val ?? '').replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]
    ));
  }

  getFilteredTasks() {
    return this.tasks.filter((task) => {
      const matchesFilter =
        this.currentFilter === 'All Tasks' ||
        task.status === this.currentFilter ||
        (this.currentFilter === 'Overdue' && task.isOverdue);

      const matchesSearch =
        (task.title || '').toLowerCase().includes(this.searchText) ||
        (task.category || '').toLowerCase().includes(this.searchText);

      return matchesFilter && matchesSearch;
    });
  }

  renderTasks() {
    if (!this.tableBody) return;

    const filtered = this.getFilteredTasks();
    const totalPages = Math.ceil(filtered.length / this.tasksPerPage);
    if (totalPages === 0) this.currentPage = 1;
    else if (this.currentPage > totalPages) this.currentPage = totalPages;

    const startIndex = (this.currentPage - 1) * this.tasksPerPage;
    const current = filtered.slice(startIndex, startIndex + this.tasksPerPage);

    this.tableBody.innerHTML = '';
    if (!current.length) {
      this.tableBody.innerHTML = '<tr><td colspan="6" class="empty-tasks-message">No tasks found.</td></tr>';
    } else {
      current.forEach((task) => {
        const row = document.createElement('tr');
        const priorityLabel = task.smartPriority || task.priority || 'Medium';
        const priorityClass = priorityLabel.toLowerCase();
        const statusClass = task.status.toLowerCase().replace(' ', '-');
        const isCompleted = task.status === 'Completed';

        row.innerHTML = `
          <td>
            <div class="table-task-name">
              <button type="button" class="table-checkbox ${isCompleted ? 'checked' : ''}" data-action="toggle-complete" data-id="${task._id}">${isCompleted ? '✓' : ''}</button>
              <button type="button" class="task-title-button ${isCompleted ? 'completed-task-title' : ''}" data-action="details" data-id="${task._id}">${this.escapeHTML(task.title)}</button>
            </div>
          </td>
          <td>${this.escapeHTML(task.category || 'General')}</td>
          <td><span class="priority ${priorityClass}">${this.escapeHTML(priorityLabel)}</span></td>
          <td>${this.formatDate(task.dueDate)}</td>
          <td>
            <select class="status-select ${statusClass}" data-action="status" data-id="${task._id}">
              <option value="Pending" ${task.status === 'Pending' ? 'selected' : ''}>Pending</option>
              <option value="In Progress" ${task.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
              <option value="Completed" ${task.status === 'Completed' ? 'selected' : ''}>Completed</option>
            </select>
          </td>
          <td>
            <div class="table-actions">
              <button type="button" class="edit-action" data-action="edit" data-id="${task._id}" aria-label="Edit">✎</button>
              <button type="button" class="delete-action" data-action="delete" data-id="${task._id}" aria-label="Delete">×</button>
            </div>
          </td>
        `;
        this.tableBody.appendChild(row);
      });
    }

    this.updateStatistics();
    this.updateTableText(filtered.length, startIndex, current.length);
    this.renderPagination(totalPages);
  }

  updateStatistics() {
    const total = this.tasks.length;
    const pending = this.tasks.filter((t) => t.status === 'Pending').length;
    const inProgress = this.tasks.filter((t) => t.status === 'In Progress').length;
    const completed = this.tasks.filter((t) => t.status === 'Completed').length;

    const stats = document.querySelectorAll('.task-stat-card h2');
    if (stats.length >= 4) {
      stats[0].textContent = total;
      stats[1].textContent = pending;
      stats[2].textContent = inProgress;
      stats[3].textContent = completed;
    }

    const totalText = document.querySelector('.all-tasks-header p');
    if (totalText) totalText.textContent = `You have ${total} tasks in total.`;
  }

  updateTableText(total, startIndex, visibleCount) {
    const footerText = document.querySelector('.tasks-table-footer > p');
    if (!footerText) return;
    if (total === 0) {
      footerText.textContent = 'No tasks to display';
      return;
    }
    footerText.textContent = `Showing ${startIndex + 1}–${startIndex + visibleCount} of ${total} tasks`;
  }

  renderPagination(totalPages) {
    const pagination = document.querySelector('.pagination');
    if (!pagination) return;
    pagination.innerHTML = '';
    if (totalPages <= 1) {
      pagination.style.display = 'none';
      return;
    }
    pagination.style.display = 'flex';

    const prev = document.createElement('button');
    prev.type = 'button';
    prev.textContent = '←';
    prev.disabled = this.currentPage === 1;
    prev.addEventListener('click', () => { this.currentPage--; this.renderTasks(); });
    pagination.appendChild(prev);

    for (let p = 1; p <= totalPages; p++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = p;
      if (p === this.currentPage) btn.classList.add('current-page');
      btn.addEventListener('click', () => { this.currentPage = p; this.renderTasks(); });
      pagination.appendChild(btn);
    }

    const next = document.createElement('button');
    next.type = 'button';
    next.textContent = '→';
    next.disabled = this.currentPage === totalPages;
    next.addEventListener('click', () => { this.currentPage++; this.renderTasks(); });
    pagination.appendChild(next);
  }

  showTaskModal(task = null) {
    document.getElementById('taskModal')?.remove();
    const modal = document.createElement('div');
    modal.id = 'taskModal';
    modal.innerHTML = `
      <div class="task-modal-content">
        <div class="task-modal-header">
          <div>
            <h2>${task ? 'Edit Task' : 'Add New Task'}</h2>
            <p>Fill in the details below.</p>
          </div>
          <button type="button" id="closeTaskModal" class="modal-close">&times;</button>
        </div>
        <form id="taskModalForm">
          <div class="modal-field">
            <label for="modalTaskTitle">Task Name</label>
            <input id="modalTaskTitle" type="text" placeholder="Enter task name" required>
          </div>
          <div class="modal-field">
            <label for="modalTaskCategory">Category</label>
            <input id="modalTaskCategory" type="text" placeholder="e.g. Web Development" required>
          </div>
          <div class="modal-row">
            <div class="modal-field">
              <label for="modalTaskPriority">Priority</label>
              <select id="modalTaskPriority">
                <option value="High">High</option>
                <option value="Medium" selected>Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div class="modal-field">
              <label for="modalTaskDate">Due Date</label>
              <input id="modalTaskDate" type="date" required>
            </div>
          </div>
          <div class="task-modal-actions">
            <button type="button" id="cancelTaskModal" class="modal-cancel">Cancel</button>
            <button type="submit" class="modal-save">${task ? 'Save Changes' : 'Add Task'}</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(modal);

    modal.querySelector('#modalTaskTitle').value = task ? task.title : '';
    modal.querySelector('#modalTaskCategory').value = task ? task.category : '';
    modal.querySelector('#modalTaskPriority').value = task ? task.priority : 'Medium';
    modal.querySelector('#modalTaskDate').value = task ? this.toYMD(task.dueDate) : '';

    const close = () => modal.remove();
    modal.querySelector('#closeTaskModal').addEventListener('click', close);
    modal.querySelector('#cancelTaskModal').addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

    modal.querySelector('#taskModalForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        title: modal.querySelector('#modalTaskTitle').value.trim(),
        category: modal.querySelector('#modalTaskCategory').value.trim(),
        priority: modal.querySelector('#modalTaskPriority').value,
        dueDate: modal.querySelector('#modalTaskDate').value,
      };
      if (!payload.title || !payload.dueDate) return;

      try {
        if (task) await this.api.updateTask(task._id, payload);
        else await this.api.createTask(payload);
        close();
        this.currentPage = 1;
        await this.loadTasks();
      } catch (err) {
        alert(err.message || 'Could not save task.');
      }
    });
  }

  createDetailsModal() {
    if (document.getElementById('taskDetailsModal')) return;
    const modal = document.createElement('div');
    modal.id = 'taskDetailsModal';
    modal.style.display = 'none';
    modal.innerHTML = `
      <div class="task-details-content">
        <div class="details-top">
          <div>
            <h2 id="detailsTaskTitle">Task Details</h2>
            <p id="detailsTaskInfo"></p>
          </div>
          <button type="button" class="details-close" id="closeDetailsModal">&times;</button>
        </div>
        <div class="details-section">
          <h3>Notes</h3>
          <textarea id="taskNotes" class="details-notes" placeholder="Write task notes here..."></textarea>
        </div>
        <div class="details-section">
          <h3>Checklist</h3>
          <div class="checklist-input-row">
            <input type="text" id="checklistInput" class="checklist-input" placeholder="Add a checklist item...">
            <button type="button" id="addChecklistItem" class="checklist-add">+ Add</button>
          </div>
          <div id="checklistList" class="checklist-list"></div>
        </div>
        <div class="details-footer">
          <span class="details-save-status" id="detailsSaveStatus">Saved to MongoDB automatically.</span>
          <button type="button" class="details-done-button" id="detailsDoneButton">Done</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const close = () => {
      modal.style.display = 'none';
      this.activeDetailsTask = null;
    };
    modal.querySelector('#closeDetailsModal').addEventListener('click', close);
    modal.querySelector('#detailsDoneButton').addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

    modal.querySelector('#taskNotes').addEventListener('input', (e) => {
      if (!this.activeDetailsTask) return;
      this.activeDetailsTask.notes = e.target.value;
      clearTimeout(this.notesTimer);
      this.notesTimer = setTimeout(() => this.persistDetails(), 400);
    });

    modal.querySelector('#addChecklistItem').addEventListener('click', () => this.addChecklistItem());
    modal.querySelector('#checklistInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); this.addChecklistItem(); }
    });

    modal.querySelector('#checklistList').addEventListener('change', (e) => {
      if (!e.target.matches('.checklist-checkbox') || !this.activeDetailsTask) return;
      const idx = Number(e.target.dataset.index);
      if (!this.activeDetailsTask.checklist[idx]) return;
      this.activeDetailsTask.checklist[idx].completed = e.target.checked;
      this.renderChecklist();
      this.persistDetails();
    });

    modal.querySelector('#checklistList').addEventListener('click', (e) => {
      const del = e.target.closest('.checklist-delete');
      if (!del || !this.activeDetailsTask) return;
      this.activeDetailsTask.checklist.splice(Number(del.dataset.index), 1);
      this.renderChecklist();
      this.persistDetails();
    });
  }

  async persistDetails() {
    if (!this.activeDetailsTask) return;
    const statusEl = document.getElementById('detailsSaveStatus');
    try {
      await this.api.updateTask(this.activeDetailsTask._id, {
        notes: this.activeDetailsTask.notes || '',
        checklist: this.activeDetailsTask.checklist || [],
      });
      if (statusEl) statusEl.textContent = 'Saved to MongoDB ✓';
    } catch {
      if (statusEl) statusEl.textContent = 'Failed to save changes.';
    }
  }

  openDetailsModal(id) {
    const task = this.tasks.find((t) => t._id === id);
    if (!task) return;
    if (!Array.isArray(task.checklist)) task.checklist = [];
    this.activeDetailsTask = task;

    const modal = document.getElementById('taskDetailsModal');
    modal.querySelector('#detailsTaskTitle').textContent = task.title;
    modal.querySelector('#detailsTaskInfo').textContent =
      `${task.category || 'General'} • ${task.smartPriority || task.priority} Priority • Due ${this.formatDate(task.dueDate)}`;
    modal.querySelector('#taskNotes').value = task.notes || '';
    modal.querySelector('#detailsSaveStatus').textContent = 'Changes save automatically to MongoDB.';
    modal.style.display = 'flex';
    this.renderChecklist();
  }

  addChecklistItem() {
    const input = document.getElementById('checklistInput');
    const val = input.value.trim();
    if (!val || !this.activeDetailsTask) return;
    this.activeDetailsTask.checklist.push({ text: val, completed: false });
    input.value = '';
    this.renderChecklist();
    this.persistDetails();
  }

  renderChecklist() {
    const list = document.getElementById('checklistList');
    if (!list || !this.activeDetailsTask) return;
    list.innerHTML = '';
    if (!this.activeDetailsTask.checklist.length) {
      list.innerHTML = '<p class="checklist-empty">No checklist items yet.</p>';
      return;
    }
    this.activeDetailsTask.checklist.forEach((item, index) => {
      const div = document.createElement('div');
      div.className = `checklist-item ${item.completed ? 'done' : ''}`;
      div.innerHTML = `
        <input type="checkbox" class="checklist-checkbox" data-index="${index}" ${item.completed ? 'checked' : ''}>
        <span>${this.escapeHTML(item.text)}</span>
        <button type="button" class="checklist-delete" data-index="${index}">×</button>
      `;
      list.appendChild(div);
    });
  }

  bindEvents() {
    if (this.addButton) {
      this.addButton.addEventListener('click', () => this.showTaskModal());
    }
    if (this.searchInput) {
      this.searchInput.addEventListener('input', (e) => {
        this.searchText = e.target.value.toLowerCase().trim();
        this.currentPage = 1;
        this.renderTasks();
      });
    }
    this.filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.filterButtons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.currentFilter = btn.textContent.trim();
        this.currentPage = 1;
        this.renderTasks();
      });
    });

    if (this.tableBody) {
      this.tableBody.addEventListener('click', async (event) => {
        const btn = event.target.closest('button[data-action]');
        if (!btn) return;
        const { action, id } = btn.dataset;
        const task = this.tasks.find((t) => t._id === id);
        if (!task) return;

        if (action === 'details') this.openDetailsModal(id);
        if (action === 'edit') this.showTaskModal(task);
        if (action === 'delete') {
          await this.api.deleteTask(id);
          await this.loadTasks();
        }
        if (action === 'toggle-complete') {
          const nextStatus = task.status === 'Completed' ? 'Pending' : 'Completed';
          await this.api.updateTask(id, { status: nextStatus });
          await this.loadTasks();
        }
      });

      this.tableBody.addEventListener('change', async (event) => {
        if (!event.target.matches('.status-select')) return;
        await this.api.updateTask(event.target.dataset.id, { status: event.target.value });
        await this.loadTasks();
      });
    }
  }

  addStyles() {
    if (document.getElementById('tasklyDynamicStyles')) return;
    const style = document.createElement('style');
    style.id = 'tasklyDynamicStyles';
    style.textContent = `
      .status-select { appearance: none; border: none; outline: none; padding: 7px 25px 7px 10px; border-radius: 7px; font-family: inherit; font-size: 10px; font-weight: 600; cursor: pointer; }
      .status-select.pending { background-color: var(--orange-light); color: var(--orange); }
      .status-select.in-progress { background-color: #E8F0FF; color: #5686D9; }
      .status-select.completed { background-color: var(--green-light); color: var(--green); }
      .empty-tasks-message { text-align: center; padding: 45px 20px !important; color: var(--text-light) !important; font-size: 13px !important; }
      #taskModal, #taskDetailsModal { position: fixed; inset: 0; background: rgba(25,26,42,.55); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; padding: 20px; z-index: 9999; }
      .task-modal-content { background: var(--white); color: var(--text-dark); width: 100%; max-width: 480px; padding: 30px; border-radius: 20px; box-shadow: 0 20px 60px rgba(0,0,0,.2); }
      .task-modal-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 22px; }
      .task-modal-header h2 { font-size: 21px; margin-bottom: 6px; }
      .task-modal-header p { color: var(--text-medium); font-size: 12px; }
      .modal-close, .details-close { background: var(--background); color: var(--text-medium); width: 34px; height: 34px; border-radius: 9px; font-size: 22px; }
      .modal-field { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
      .modal-field label { font-size: 12px; font-weight: 600; }
      .modal-field input, .modal-field select { width: 100%; height: 44px; padding: 0 12px; border: 1px solid var(--border); border-radius: 10px; background: var(--background); color: var(--text-dark); font: inherit; font-size: 13px; }
      .modal-row { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
      .task-modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 12px; }
      .task-modal-actions button { padding: 11px 18px; border-radius: 10px; font-size: 12px; font-weight: 600; }
      .modal-cancel { background: var(--background); color: var(--text-medium); }
      .modal-save { background: var(--primary); color: #fff; }
      .task-details-content { width: 100%; max-width: 620px; max-height: 90vh; overflow-y: auto; background: var(--white); color: var(--text-dark); border-radius: 18px; padding: 28px; }
      .details-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 15px; margin-bottom: 22px; }
      .details-top p { color: var(--text-light); font-size: 11px; margin-top: 4px; }
      .details-section { margin-bottom: 20px; }
      .details-section h3 { font-size: 13px; margin-bottom: 10px; }
      .details-notes { width: 100%; min-height: 130px; border: 1px solid var(--border); border-radius: 10px; padding: 12px; background: var(--background); color: var(--text-dark); font-family: inherit; font-size: 12px; }
      .checklist-input-row { display: flex; gap: 8px; margin-bottom: 12px; }
      .checklist-input { flex: 1; border: 1px solid var(--border); border-radius: 9px; padding: 10px; background: var(--background); color: var(--text-dark); font-size: 12px; }
      .checklist-add, .details-done-button { padding: 10px 16px; border-radius: 9px; background: var(--primary); color: #fff; font-size: 12px; font-weight: 600; }
      .checklist-list { display: flex; flex-direction: column; gap: 8px; }
      .checklist-item { display: flex; align-items: center; gap: 10px; padding: 10px; border: 1px solid var(--border); border-radius: 9px; }
      .checklist-item span { flex: 1; font-size: 12px; }
      .checklist-item.done span { text-decoration: line-through; color: var(--text-light); }
      .checklist-delete { background: transparent; color: var(--red); font-size: 16px; }
      .checklist-empty { color: var(--text-light); font-size: 11px; }
      .details-footer { display: flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--border); padding-top: 16px; }
      .details-save-status { font-size: 11px; color: var(--green); }
      .task-title-button { background: transparent; color: inherit; padding: 0; text-align: left; font: inherit; cursor: pointer; }
      .task-title-button:hover { color: var(--primary); }
      .table-checkbox { width: 18px; height: 18px; border: 1.5px solid #D8DBE5; border-radius: 5px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; background: transparent; color: #fff; font-size: 12px; }
      .table-checkbox.checked { background: var(--green); border-color: var(--green); }
      .completed-task-title { text-decoration: line-through; color: var(--text-light) !important; }
    `;
    document.head.appendChild(style);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (document.querySelector('.tasks-table')) {
    new TaskManager(tasklyAPI);
  }
});