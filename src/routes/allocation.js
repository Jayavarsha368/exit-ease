const express = require('express');
const User = require('../models/User');
const { protect, restrictTo } = require('../middleware/auth');

const router = express.Router();

// GET /api/allocation/students — list all students
router.get('/students', protect, restrictTo('staff', 'admin'), async (req, res) => {
  try {
    const students = await User.find({ role: 'student' }).select('-password').sort('room');
    res.json({ success: true, students });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PATCH /api/allocation/:id/room — assign room to student
router.patch('/:id/room', protect, restrictTo('staff', 'admin'), async (req, res) => {
  try {
    const { room } = req.body;
    const student = await User.findByIdAndUpdate(
      req.params.id,
      { room },
      { new: true, runValidators: true }
    ).select('-password');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    res.json({ success: true, student });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;