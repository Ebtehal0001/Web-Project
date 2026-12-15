const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
router.use(auth);

const {
  getTasks,
  createTask,
  updateTask,
  deleteTask
} = require('../controllers/taskController');

// Get all tasks and create a new task
router.route('/')
  .get(getTasks)
  .post(createTask);

// Update and delete a specific task
router.route('/:id')
  .put(updateTask)
  .delete(deleteTask);

module.exports = router;