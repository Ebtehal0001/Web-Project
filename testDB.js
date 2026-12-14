require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');
const Task = require('./models/Task');

async function testCRUD() {
  try {
    await connectDB();

    // 1. Create test user
    const user = await User.create({
      fullName: 'Test Student',
      email: `test_${Date.now()}@university.edu`,
      password: 'hashed_password_example',
      university: 'Imam University',
      major: 'Computer Science',
    });
    console.log('1) User created:', user.fullName);

    // 2. Create test task
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const task = await Task.create({
      user: user._id,
      title: 'Web Development Project',
      category: 'CS1445',
      dueDate: tomorrow,
      priority: 'Medium',
      status: 'Pending',
    });
    console.log('2) Task created:', task.title, '| Smart Meta:', task.getSmartMeta());

    // 3. Read & Update task
    task.status = 'Completed';
    await task.save();
    const fetched = await Task.findById(task._id);
    console.log('3) Task updated & fetched. Status:', fetched.status);

    // 4. Clean up test data
    await Task.deleteOne({ _id: task._id });
    await User.deleteOne({ _id: user._id });
    console.log('4) Test data cleaned up. CRUD test PASSED!');
  } catch (err) {
    console.error('CRUD test failed:', err.message);
  } finally {
    await mongoose.connection.close();
  }
}

testCRUD();