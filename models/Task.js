const mongoose = require('mongoose');

const taskSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
    },
    category: {
      type: String,
      trim: true,
      default: 'General',
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    dueDate: {
      type: Date,
      required: [true, 'Due date is required'],
    },
    priority: {
      type: String,
      enum: ['High', 'Medium', 'Low'],
      default: 'Medium',
    },
    status: {
      type: String,
      enum: ['Pending', 'In Progress', 'Completed'],
      default: 'Pending',
    },
  },
  { timestamps: true }
);

// Smart Priority helper (calculates urgency based on dueDate)
taskSchema.methods.getSmartMeta = function () {
  const now = new Date();
  const msPerDay = 1000 * 60 * 60 * 24;
  const daysRemaining = Math.ceil((this.dueDate - now) / msPerDay);

  const isCompleted = this.status === 'Completed';
  const isOverdue = !isCompleted && daysRemaining < 0;
  const isApproaching = !isCompleted && daysRemaining >= 0 && daysRemaining <= 2;

  let smartPriority = this.priority;
  if (!isCompleted) {
    if (isOverdue || daysRemaining <= 2) {
      smartPriority = 'High';
    } else if (daysRemaining <= 5) {
      smartPriority = 'Medium';
    } else {
      smartPriority = 'Low';
    }
  }

  return {
    daysRemaining,
    isOverdue,
    isApproaching,
    smartPriority,
  };
};

module.exports = mongoose.model('Task', taskSchema);