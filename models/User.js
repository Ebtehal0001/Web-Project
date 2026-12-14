const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
    },
    university: {
      type: String,
      trim: true,
      default: '',
    },
    major: {
      type: String,
      trim: true,
      default: '',
    },
    preferences: {
      language: { type: String, enum: ['en', 'ar'], default: 'en' },
      timezone: { type: String, default: 'riyadh' },
      theme: { type: String, enum: ['light', 'dark'], default: 'light' },
      notifications: {
        taskReminders: { type: Boolean, default: true },
        deadlineAlerts: { type: Boolean, default: true },
        completionUpdates: { type: Boolean, default: false },
      },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);