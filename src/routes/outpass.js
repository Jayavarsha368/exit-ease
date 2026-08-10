const express = require('express');
const QRCode = require('qrcode');
const crypto = require('crypto');
const Outpass = require('../models/Outpass');
const { protect, restrictTo } = require('../middleware/auth');
const { sendMail } = require('../utils/mailer');
const { sendSMS } = require('../utils/sms');

const router = express.Router();

const createUniqueQrToken = async () => {
  let token;
  let exists = true;
  while (exists) {
    token = crypto.randomBytes(20).toString('hex');
    exists = await Outpass.exists({ qrToken: token });
  }
  return token;
};

const normalizeEmail = (value) => {
  if (!value) return '';
  return value.toString().trim().toLowerCase();
};

const normalizePhone = (value) => {
  if (!value) return '';
  return value.toString().replace(/\D/g, '');
};

const findParentOutpasses = async (parentEmail, parentPhone) => {
  const normalizedParentEmail = normalizeEmail(parentEmail);
  const normalizedParentPhone = normalizePhone(parentPhone);

  const outpasses = await Outpass.find()
    .sort('-createdAt')
    .populate('student', 'name rollNumber room email');

  return outpasses.filter((outpass) => {
    // Use denormalized parent contact info stored in the outpass itself
    const studentParentEmail = normalizeEmail(outpass.studentParentEmail);
    const studentParentPhone = normalizePhone(outpass.studentParentPhone);
    
    if (studentParentEmail && studentParentEmail === normalizedParentEmail) return true;
    if (normalizedParentPhone && studentParentPhone && studentParentPhone === normalizedParentPhone) return true;
    return false;
  });
};

const notifyParentBySms = async (student, message) => {
  if (!student?.parentPhone) {
    console.warn(`Parent SMS skipped: missing parentPhone for student ${student?._id || 'unknown'}`);
    return;
  }

  try {
    await sendSMS(student.parentPhone, message);
  } catch (err) {
    console.error(`Parent SMS delivery failed for ${student._id || 'unknown'}: ${err.message}`);
  }
};

router.post('/', protect, restrictTo('student'), async (req, res) => {
  try {
    const { leaveType, reason, destination, fromDate, toDate } = req.body;
    const validLeaveTypes = ['home', 'medical', 'personal', 'emergency', 'other'];
    if (!validLeaveTypes.includes(leaveType)) {
      return res.status(400).json({ success: false, message: 'Invalid leave type' });
    }

    const outpass = await Outpass.create({
      student: req.user._id,
      leaveType,
      reason,
      destination,
      fromDate,
      toDate,

      // Snapshot student details so requests retain student info even if user changes
      studentName: req.user.name,
      studentRollNumber: req.user.rollNumber,
      studentRoom: req.user.room,
      studentEmail: req.user.email,
      studentPhone: req.user.phone,
      studentParentEmail: req.user.parentEmail,
      studentParentPhone: req.user.parentPhone,
    });

    req.app.get('io').to('staff').emit('new_request', {
      message: 'New outpass request from ' + req.user.name,
      outpassId: outpass._id,
    });

    // Notify parent by email (informational) when student submits a request
    try {
      const student = req.user;
      if (student.parentEmail) {
        await sendMail(student.parentEmail, 'Outpass Request Submitted',
          '<h2>EXIT-EASE Notification</h2>' +
          '<p>Dear Parent,</p>' +
          '<p>Your ward <strong>' + student.name + '</strong> has submitted an outpass request.</p>' +
          '<p><strong>Reason:</strong> ' + (reason || '—') + '</p>' +
          '<p><strong>Destination:</strong> ' + (destination || '—') + '</p>' +
          '<p>The request is now pending staff review. You will receive another email when staff approves or rejects this request.</p>'
        );
      }
    } catch (err) {
      console.warn('Failed to send parent notification email:', err.message || err);
    }

    res.status(201).json({ success: true, outpass });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/my', protect, restrictTo('student'), async (req, res) => {
  try {
    const outpasses = await Outpass.find({ student: req.user._id })
      .sort('-createdAt')
      .populate('reviewedBy', 'name');
    res.json({ success: true, outpasses });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/pending', protect, restrictTo('staff', 'admin'), async (req, res) => {
  try {
    const outpasses = await Outpass.find({ staffStatus: 'pending' })
      .sort('-createdAt')
      .populate('student', 'name rollNumber room email parentEmail');
    res.json({ success: true, outpasses });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET pending approvals for a parent (staff approved, awaiting parent)
router.get('/parent-pending', protect, restrictTo('parent'), async (req, res) => {
  try {
    const parentEmail = req.user.email;
    const parentPhone = req.user.phone;
    const parentOutpasses = await findParentOutpasses(parentEmail, parentPhone);
    const requests = parentOutpasses.filter(op => op.staffStatus === 'approved' && op.parentStatus === 'pending');
    res.json({ success: true, requests });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/parent-requests', protect, restrictTo('parent'), async (req, res) => {
  try {
    const parentEmail = req.user.email;
    const parentPhone = req.user.phone;
    console.log(`📌 Parent-requests called for: ${parentEmail} / ${parentPhone}`);
    const requests = await findParentOutpasses(parentEmail, parentPhone);
    console.log(`📌 Found ${requests.length} requests for this parent`);
    res.json({ success: true, requests });
  } catch (err) {
    console.error(`❌ Parent-requests error: ${err.message}`);
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/all', protect, restrictTo('staff', 'admin'), async (req, res) => {
  try {
    const outpasses = await Outpass.find()
      .sort('-createdAt')
      .populate('student', 'name rollNumber room email')
      .populate('reviewedBy', 'name');
    res.json({ success: true, outpasses });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.patch('/:id/staff-review', protect, restrictTo('staff', 'admin'), async (req, res) => {
  try {
    const { action, remarks } = req.body;
    const outpass = await Outpass.findById(req.params.id).populate('student');
    if (!outpass) return res.status(404).json({ success: false, message: 'Outpass not found' });

    outpass.staffStatus = action === 'approve' ? 'approved' : 'rejected';
    outpass.staffRemarks = remarks;
    outpass.reviewedBy = req.user._id;
    outpass.reviewedAt = new Date();
    outpass.status = action === 'approve' ? 'staff_approved' : 'rejected';

    await outpass.save();

    const student = outpass.student;
    req.app.get('io').to(student._id.toString()).emit('outpass_update', {
      outpassId: outpass._id,
      status: outpass.staffStatus,
      message: action === 'approve'
        ? '✅ Your outpass was approved by staff. Waiting for parent confirmation.'
        : '❌ Your outpass was rejected. Reason: ' + remarks,
    });

    await sendMail(student.email, 'Outpass Request Update',
      '<h2>EXIT-EASE Notification</h2>' +
      '<p>Dear ' + student.name + ',</p>' +
      '<p>Your outpass request has been <strong>' + outpass.staffStatus + '</strong> by hostel staff.</p>' +
      (remarks ? '<p>Remarks: ' + remarks + '</p>' : '')
    );

    await notifyParentBySms(student, action === 'approve'
      ? `Hi, your ward ${student.name} has a staff-approved outpass request. Please confirm it using the parent dashboard.`
      : `Hi, your ward ${student.name} had their outpass request rejected by staff. Remarks: ${remarks || 'No remarks.'}`
    );

    // ── Notify parent dashboard via socket when staff APPROVES ──
    if (action === 'approve') {
      try {
        const User = require('../models/User');
        const parentUser = await User.findOne({
          email: outpass.studentParentEmail,
          role: 'parent'
        });
        if (parentUser) {
          req.app.get('io').to(parentUser._id.toString()).emit('parent_approval_needed', {
            message: `⚠️ Your ward ${student.name} has a leave request waiting for YOUR approval!`,
            outpassId: outpass._id,
          });
          console.log(`🔔 Parent notified via socket: ${parentUser.email}`);
        } else {
          console.log(`ℹ️ Parent not registered yet for: ${outpass.studentParentEmail}`);
        }
      } catch (err) {
        console.warn('Parent socket notify failed:', err.message);
      }
    }

    res.json({ success: true, outpass });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.patch('/:id/parent-review', protect, restrictTo('parent'), async (req, res) => {
  try {
    const { action, remarks } = req.body;
    const outpass = await Outpass.findById(req.params.id).populate('student');
    if (!outpass) return res.status(404).json({ success: false, message: 'Not found' });
    if (outpass.staffStatus !== 'approved')
      return res.status(400).json({ success: false, message: 'Staff has not approved yet' });

    outpass.parentStatus = action === 'approve' ? 'approved' : 'rejected';
    outpass.parentRemarks = remarks;
    outpass.parentApprovedAt = new Date();

    if (action === 'approve') {
      outpass.status = 'fully_approved';
      outpass.qrToken = await createUniqueQrToken();
      const qrData = JSON.stringify({ outpassId: outpass._id, token: outpass.qrToken });
      outpass.qrCode = await QRCode.toDataURL(qrData);
      await outpass.save();
      const student = outpass.student;

      req.app.get('io').to(student._id.toString()).emit('outpass_update', {
        outpassId: outpass._id,
        status: 'fully_approved',
        qrCode: outpass.qrCode,
        message: '🎉 Your outpass is fully approved! QR code generated.',
      });

      await sendMail(student.email, '✅ Outpass Approved — QR Code',
        '<h2>EXIT-EASE — Outpass Fully Approved!</h2>' +
        '<p>Dear ' + student.name + ', your outpass has been approved.</p>' +
        '<p>Show the QR code at the gate when leaving.</p>' +
        '<p>Login to EXIT-EASE to view your QR code.</p>' +
        '<p><strong>Destination:</strong> ' + outpass.destination + '</p>' +
        '<p><strong>Valid:</strong> ' + new Date(outpass.fromDate).toDateString() + ' – ' + new Date(outpass.toDate).toDateString() + '</p>'
      );

      await notifyParentBySms(student,
        `Your ward ${student.name}'s leave request has been approved and QR code generated. View details in the student portal.`
      );
    } else {
      outpass.status = 'rejected';
      await outpass.save();
      const student = outpass.student;
      await notifyParentBySms(student,
        `Your ward ${student.name}'s leave request has been rejected. Remarks: ${remarks || 'No remarks.'}`
      );
    }

    res.json({ success: true, message: 'Parent ' + action + 'd the outpass', outpass });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:id', protect, async (req, res) => {
  try {
    const outpass = await Outpass.findById(req.params.id)
      .populate('student', 'name rollNumber room email phone parentEmail parentPhone')
      .populate('reviewedBy', 'name');
    if (!outpass) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, outpass });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
