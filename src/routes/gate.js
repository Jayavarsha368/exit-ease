const express = require('express');
const Outpass = require('../models/Outpass');
const { protect, restrictTo } = require('../middleware/auth');

const router = express.Router();

// POST /api/gate/scan — scan QR on exit or entry
router.post('/scan', protect, restrictTo('security', 'admin'), async (req, res) => {
  try {
    const { outpassId, token } = req.body;

    const outpass = await Outpass.findById(outpassId).populate('student', 'name rollNumber room');
    if (!outpass) return res.status(404).json({ success: false, message: 'Invalid QR — Outpass not found' });

    if (outpass.status !== 'fully_approved')
      return res.status(403).json({ success: false, message: '❌ Outpass not approved. Entry denied.' });

    if (outpass.qrToken !== token)
      return res.status(403).json({ success: false, message: '❌ Invalid QR token. Entry denied.' });

    const now = new Date();

    // Check date validity
    if (now < new Date(outpass.fromDate) || now > new Date(new Date(outpass.toDate).setHours(23, 59, 59)))
      return res.status(403).json({ success: false, message: '❌ Outpass expired or not yet valid.' });

    let action;
    if (!outpass.exitTime) {
      // First scan = EXIT
      outpass.exitTime = now;
      outpass.scannedByExit = req.user._id;
      action = 'exit';
    } else if (!outpass.entryTime) {
      // Second scan = ENTRY
      outpass.entryTime = now;
      outpass.scannedByEntry = req.user._id;
      action = 'entry';
    } else {
      return res.status(400).json({ success: false, message: 'Student already returned.' });
    }

    await outpass.save();

    // Notify student
    req.app.get('io').to(outpass.student._id.toString()).emit('gate_scan', {
      action,
      time: now,
      message: action === 'exit'
        ? `🚪 Exit recorded at ${now.toLocaleTimeString()}`
        : `🏠 Entry recorded at ${now.toLocaleTimeString()}`,
    });

    res.json({
      success: true,
      action,
      student: outpass.student,
      time: now,
      message: action === 'exit'
        ? `✅ EXIT granted for ${outpass.student.name} at ${now.toLocaleTimeString()}`
        : `✅ ENTRY recorded for ${outpass.student.name} at ${now.toLocaleTimeString()}`,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/gate/logs — all exit/entry logs for today
router.get('/logs', protect, restrictTo('security', 'staff', 'admin'), async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const logs = await Outpass.find({
      $or: [{ exitTime: { $gte: today } }, { entryTime: { $gte: today } }],
    })
      .populate('student', 'name rollNumber room')
      .sort('-exitTime');

    res.json({ success: true, logs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;