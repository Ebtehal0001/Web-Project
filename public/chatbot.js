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

  capitalize(str) {
    return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
  }

  formatTaskList(list) {
    if (!list.length) return "You don't have any tasks in this category.";
    return list.map((t) => `• ${this.escapeHTML(t.title)} (${this.escapeHTML(t.category || 'General')})`).join('<br>');
  }

  parseNaturalDate(text) {
    const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    if (isoMatch) return isoMatch[1];

    const today = new Date();
    if (/\btoday\b/i.test(text)) {
      return today.toISOString().slice(0, 10);
    }
    if (/\btomorrow\b/i.test(text)) {
      const tom = new Date(today.getTime() + 86400000);
      return tom.toISOString().slice(0, 10);
    }

    const months = {
      jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
      apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
      aug: 8, august: 8, sep: 9, september: 9, oct: 10, october: 10,
      nov: 11, november: 11, dec: 12, december: 12,
    };

    const dmy = text.match(/\b(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+(\d{4}))?\b/i);
    if (dmy) {
      const day = String(Number(dmy[1])).padStart(2, '0');
      const month = String(months[dmy[2].toLowerCase()]).padStart(2, '0');
      const year = dmy[3] || today.getFullYear();
      return `${year}-${month}-${day}`;
    }

    const mdy = text.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:,?\s+(\d{4}))?\b/i);
    if (mdy) {
      const month = String(months[mdy[1].toLowerCase()]).padStart(2, '0');
      const day = String(Number(mdy[2])).padStart(2, '0');
      const year = mdy[3] || today.getFullYear();
      return `${year}-${month}-${day}`;
    }

    // Default: tomorrow
    return new Date(today.getTime() + 86400000).toISOString().slice(0, 10);
  }

  async tryCreateTaskFromMessage(message) {
    if (!/\b(add|create)\b.*\btask\b/i.test(message)) return null;

    const prioMatch = message.match(/\b(high|medium|low)\b/i);
    const priority = prioMatch ? this.capitalize(prioMatch[1].toLowerCase()) : 'Medium';
    const dueDate = this.parseNaturalDate(message);

    // Extract part after "task"
    const afterTask = message.replace(/^.*?\btask\b\s*/i, '').trim();
    const catMatch = afterTask.match(/\bfor\s+([a-zA-Z0-9\s]+?)(?=\s+(?:on|due|by|with|high|medium|low)\b|$)/i);
    const category = catMatch ? this.capitalize(catMatch[1].trim()) : 'General';

    const titlePart = afterTask
      .replace(/\bfor\s+[a-zA-Z0-9\s]+?(?=\s+(?:on|due|by|with|high|medium|low)\b|$)/i, '')
      .replace(/\b(on|due|by)\s+.*$/i, '')
      .replace(/\bwith\s+(high|medium|low)\s*(priority)?\b/i, '')
      .replace(/\b(high|medium|low)\s*(priority)?\b/i, '')
      .trim();

    const title = this.capitalize(titlePart || 'New Task');

    const data = await this.api.createTask({ title, category, priority, dueDate });
    this.api.emit('taskly:task-created', { task: data.task });

    return `Done! ✅ I added <strong>${this.escapeHTML(title)}</strong> (${this.escapeHTML(category)} · ${priority} Priority · Due ${dueDate}) to your tasks!`;
  }

  async getResponse(message) {
    const text = message.toLowerCase().trim();

    // 1. Add task directly via chat
    const createdReply = await this.tryCreateTaskFromMessage(message);
    if (createdReply) return createdReply;

    const tasks = this.tasks;
    const completed = tasks.filter((t) => t.status === 'Completed');
    const pending = tasks.filter((t) => t.status === 'Pending');
    const inProgress = tasks.filter((t) => t.status === 'In Progress');
    const overdue = tasks.filter((t) => t.isOverdue);
    const upcoming = tasks.filter((t) => t.isApproaching);
    const pct = tasks.length ? Math.round((completed.length / tasks.length) * 100) : 0;

    // 2. Priority queries (High / Medium / Low)
    if (text.includes('high priority') || (text.includes('high') && text.includes('task'))) {
      const high = tasks.filter((t) => (t.smartPriority || t.priority) === 'High' && t.status !== 'Completed');
      return high.length
        ? `Yes! You have ${high.length} high-priority task${high.length === 1 ? '' : 's'}:<br>${this.formatTaskList(high)}`
        : 'No, you have no active high-priority tasks right now!';
    }
    if (text.includes('medium priority') || (text.includes('medium') && text.includes('task'))) {
      const med = tasks.filter((t) => (t.smartPriority || t.priority) === 'Medium' && t.status !== 'Completed');
      return `You have ${med.length} medium-priority task${med.length === 1 ? '' : 's'}:<br>${this.formatTaskList(med)}`;
    }
    if (text.includes('low priority') || (text.includes('low') && text.includes('task'))) {
      const low = tasks.filter((t) => (t.smartPriority || t.priority) === 'Low' && t.status !== 'Completed');
      return `You have ${low.length} low-priority task${low.length === 1 ? '' : 's'}:<br>${this.formatTaskList(low)}`;
    }

    // 3. Status & stats queries
    if (text.includes('help') || text.includes('what can you do') || text.includes('مساعدة')) {
      return 'I can help you with:<br>• Checking high/medium/low priority tasks<br>• Checking overdue & upcoming deadlines<br>• Viewing total tasks & progress<br>• Adding a new task (e.g. "Add task Quiz for Physics on 29 December with medium priority")';
    }
    if (text.includes('overdue') || text.includes('late') || text.includes('متأخرة')) {
      return `You have ${overdue.length} overdue tasks.<br>${this.formatTaskList(overdue)}`;
    }
    if (text.includes('upcoming') || text.includes('deadline') || text.includes('due soon') || text.includes('موعد')) {
      return `You have ${upcoming.length} tasks due within the next 3 days.<br>${this.formatTaskList(upcoming)}`;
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
    if (text.includes('how many') || text.includes('total') || text.includes('all tasks') || text.includes('my tasks') || text.includes('عدد المهام')) {
      return `You currently have ${tasks.length} tasks in total:<br>${this.formatTaskList(tasks)}`;
    }

    // 4. Greetings & thanks (checked last so they don't block real questions!)
    if (/\b(hi|hello|hey|good morning|good afternoon)\b/.test(text) || text.includes('مرحبا') || text.includes('هلا')) {
      return 'Hello! 👋 Ask me about your high-priority tasks, deadlines, progress, or say "Add task Quiz for Physics on 29 December with medium priority"!';
    }
    if (/\b(bye|goodbye|thanks|thank you)\b/.test(text) || text.includes('شكرا')) {
      return "You're welcome! Good luck with your studies. 💜";
    }

    return 'Try asking about your high-priority tasks, overdue tasks, progress, or say "Add task Quiz for Physics on 29 December with medium priority"!';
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

    try {
      const data = await this.api.getTasks();
      this.tasks = data.tasks || [];
      const response = await this.getResponse(message);
      setTimeout(() => this.addMessage(response, 'bot'), 250);
    } catch (err) {
      this.addMessage(`Sorry, something went wrong: ${this.escapeHTML(err.message)}`, 'bot');
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new ChatbotAssistant(tasklyAPI);
});