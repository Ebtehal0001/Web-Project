class ChatbotAssistant {
  constructor(api) {
    this.api = api;
    this.chatForm = document.getElementById('chatForm');
    this.chatInput = document.getElementById('chatInput');
    this.chatMessages = document.getElementById('chatMessages');
    if (!this.chatForm || !this.chatInput || !this.chatMessages) return;

    this.tasks = [];
    this.init();
  }

  init() {
    // Receive live MongoDB tasks from DashboardController via CustomEvent
    this.api.on('taskly:tasks-updated', ({ tasks }) => {
      this.tasks = tasks || [];
    });

    this.chatForm.addEventListener('submit', (e) => this.handleSubmit(e));
  }

  escapeHTML(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]
    ));
  }

  formatTaskList(list) {
    if (!list.length) return "You don't have any tasks in this category.";
    return list.map((t) => `• ${this.escapeHTML(t.title)}`).join('<br>');
  }

  getResponse(message) {
    const text = message.toLowerCase().trim();
    const tasks = this.tasks;
    const completed = tasks.filter((t) => t.status === 'Completed');
    const pending = tasks.filter((t) => t.status === 'Pending');
    const inProgress = tasks.filter((t) => t.status === 'In Progress');
    const overdue = tasks.filter((t) => t.isOverdue);
    const upcoming = tasks.filter((t) => t.isApproaching);
    const pct = tasks.length ? Math.round((completed.length / tasks.length) * 100) : 0;

    if (/\b(hi|hello|hey|good morning|good afternoon)\b/.test(text) || text.includes('مرحبا') || text.includes('هلا')) {
      return 'Hello! 👋 How can I help you organize your tasks today?';
    }
    if (text.includes('help') || text.includes('what can you do') || text.includes('مساعدة')) {
      return 'I can help you check:<br>• Total tasks<br>• Overdue tasks<br>• Upcoming deadlines<br>• Your progress<br>• What to work on next';
    }
    if (text.includes('how many') || text.includes('total') || text.includes('عدد المهام')) {
      return `You currently have ${tasks.length} tasks in total.`;
    }
    if (text.includes('completed') || text.includes('finished') || text.includes('منجزة')) {
      return `You have completed ${completed.length} tasks.<br>${this.formatTaskList(completed)}`;
    }
    if (text.includes('in progress') || text.includes('working on') || text.includes('قيد التنفيذ')) {
      return `You have ${inProgress.length} tasks in progress.<br>${this.formatTaskList(inProgress)}`;
    }
    if (text.includes('pending') || text.includes('not started') || text.includes('معلقة')) {
      return `You have ${pending.length} pending tasks.<br>${this.formatTaskList(pending)}`;
    }
    if (text.includes('overdue') || text.includes('late') || text.includes('متأخرة')) {
      return `You have ${overdue.length} overdue tasks.<br>${this.formatTaskList(overdue)}`;
    }
    if (text.includes('upcoming') || text.includes('deadline') || text.includes('due soon') || text.includes('موعد')) {
      return `You have ${upcoming.length} tasks due within the next 3 days.<br>${this.formatTaskList(upcoming)}`;
    }
    if (text.includes('progress') || text.includes('percentage') || text.includes('إنجاز')) {
      return `Your completion rate is ${pct}% (${completed.length} of ${tasks.length} tasks completed).`;
    }
    if (text.includes('what should') || text.includes('recommend') || text.includes('next task') || text.includes('أبدأ')) {
      if (overdue.length) return `Start with this overdue task:<br><strong>${this.escapeHTML(overdue[0].title)}</strong>`;
      if (upcoming.length) return `Focus on this upcoming deadline:<br><strong>${this.escapeHTML(upcoming[0].title)}</strong>`;
      const high = tasks.find((t) => (t.smartPriority || t.priority) === 'High' && t.status !== 'Completed');
      if (high) return `Work on your high-priority task:<br><strong>${this.escapeHTML(high.title)}</strong>`;
      return 'Great job! You have no urgent tasks right now.';
    }
    if (/\b(bye|goodbye|thanks|thank you)\b/.test(text) || text.includes('شكرا')) {
      return "You're welcome! Good luck with your studies. 💜";
    }
    return 'Try asking me about your total tasks, overdue tasks, upcoming deadlines, progress, or what to start next!';
  }

  addMessage(content, sender) {
    const el = document.createElement('div');
    el.className = sender === 'user' ? 'user-message' : 'bot-message';
    if (sender === 'user') el.textContent = content;
    else el.innerHTML = content;
    this.chatMessages.appendChild(el);
    this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
  }

  async handleSubmit(event) {
    event.preventDefault();
    const message = this.chatInput.value.trim();
    if (!message) return;

    this.addMessage(message, 'user');
    this.chatInput.value = '';

    if (!this.tasks.length) {
      try {
        const data = await this.api.getTasks();
        this.tasks = data.tasks || [];
      } catch {}
    }

    setTimeout(() => this.addMessage(this.getResponse(message), 'bot'), 300);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new ChatbotAssistant(tasklyAPI);
});