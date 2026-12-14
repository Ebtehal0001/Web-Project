const Task = require('../models/Task');

const getUserId = (req) => req.userId || (req.session && req.session.userId);

// GET all tasks for logged-in user (sorted by Smart Priority) + Dashboard stats
exports.getTasks = async (req, res) => {
  try {
    const userId = getUserId(req);
    const { status, search } = req.query;

    const filter = { user: userId };
    if (status && ['Pending', 'In Progress', 'Completed'].includes(status)) {
      filter.status = status;
    }
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [{ title: regex }, { category: regex }];
    }

    const rawTasks = await Task.find(filter).sort({ dueDate: 1 });

    // Attach Smart Priority metadata
    const tasks = rawTasks.map((task) => ({
      ...task.toObject(),
      ...task.getSmartMeta(),
    }));

    // Sort: incomplete overdue/soonest first, completed last
    tasks.sort((a, b) => {
      if (a.status === 'Completed' && b.status !== 'Completed') return 1;
      if (a.status !== 'Completed' && b.status === 'Completed') return -1;
      return new Date(a.dueDate) - new Date(b.dueDate);
    });

    // Calculate stats from ALL user tasks
    const allUserTasks = await Task.find({ user: userId });
    const stats = {
      total: allUserTasks.length,
      pending: 0,
      inProgress: 0,
      completed: 0,
      overdue: 0,
      approaching: 0,
      completionRate: 0,
    };

    allUserTasks.forEach((t) => {
      const meta = t.getSmartMeta();
      if (t.status === 'Pending') stats.pending++;
      if (t.status === 'In Progress') stats.inProgress++;
      if (t.status === 'Completed') stats.completed++;
      if (meta.isOverdue) stats.overdue++;
      if (meta.isApproaching) stats.approaching++;
    });

    stats.completionRate =
      stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;

    res.json({ tasks, stats });
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch tasks', error: error.message });
  }
};

// POST create a new task
exports.createTask = async (req, res) => {
  try {
    const userId = getUserId(req);
    const { title, category, description, dueDate, priority, status } = req.body;

    if (!title || !dueDate) {
      return res.status(400).json({ message: 'Title and due date are required' });
    }

    const task = await Task.create({
      user: userId,
      title,
      category: category || 'General',
      description: description || '',
      dueDate: new Date(dueDate),
      priority: priority || 'Medium',
      status: status || 'Pending',
    });

    res.status(201).json({
      message: 'Task created successfully',
      task: { ...task.toObject(), ...task.getSmartMeta() },
    });
  } catch (error) {
    res.status(400).json({ message: 'Failed to create task', error: error.message });
  }
};

// PUT/POST update an existing task
exports.updateTask = async (req, res) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    const { title, category, description, dueDate, priority, status } = req.body;

    const task = await Task.findOne({ _id: id, user: userId });
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    if (title !== undefined) task.title = title;
    if (category !== undefined) task.category = category;
    if (description !== undefined) task.description = description;
    if (dueDate !== undefined) task.dueDate = new Date(dueDate);
    if (priority !== undefined) task.priority = priority;
    if (status !== undefined) task.status = status;

    await task.save();

    res.json({
      message: 'Task updated successfully',
      task: { ...task.toObject(), ...task.getSmartMeta() },
    });
  } catch (error) {
    res.status(400).json({ message: 'Failed to update task', error: error.message });
  }
};

// DELETE remove a task
exports.deleteTask = async (req, res) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;

    const deleted = await Task.findOneAndDelete({ _id: id, user: userId });
    if (!deleted) {
      return res.status(404).json({ message: 'Task not found' });
    }

    res.json({ message: 'Task deleted successfully' });
  } catch (error) {
    res.status(400).json({ message: 'Failed to delete task', error: error.message });
  }
};