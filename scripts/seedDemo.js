require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../src/models/User');
const Outpass = require('../src/models/Outpass');

const MONGO = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/exit-ease';

(async () => {
  try {
    await mongoose.connect(MONGO, { useNewUrlParser: true, useUnifiedTopology: true });
    console.log('Connected to MongoDB');

    // Demo parent
    const parentEmail = 'parent.demo@example.com';
    const parentPassword = 'parentpass';
    let parent = await User.findOne({ email: parentEmail });
    if (!parent) {
      parent = await User.create({
        name: 'Demo Parent',
        email: parentEmail,
        password: parentPassword,
        role: 'parent',
        phone: '9999999999'
      });
      console.log('Created parent:', parentEmail, parentPassword);
    } else {
      console.log('Parent already exists:', parentEmail);
    }

    // Demo student
    const studentEmail = 'student.demo@example.com';
    const studentPassword = 'studentpass';
    let student = await User.findOne({ email: studentEmail });
    if (!student) {
      student = await User.create({
        name: 'Demo Student',
        email: studentEmail,
        password: studentPassword,
        role: 'student',
        phone: '8888888888',
        rollNumber: 'DS-001',
        room: 'B12',
        parentEmail: parentEmail,
        parentPhone: '9999999999'
      });
      console.log('Created student:', studentEmail, studentPassword);
    } else {
      console.log('Student already exists:', studentEmail);
    }

    // Create a staff-approved outpass (awaiting parent)
    const existing = await Outpass.findOne({ student: student._id, status: 'staff_approved' });
    if (!existing) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const out = await Outpass.create({
        student: student._id,
        leaveType: 'home',
        reason: 'Family function',
        destination: 'Home town',
        fromDate: new Date(),
        toDate: tomorrow,
        staffStatus: 'approved',
        staffRemarks: 'Approved by staff for demo',
        reviewedBy: null,
        reviewedAt: new Date(),
        parentStatus: 'pending',
        status: 'staff_approved'
      });
      console.log('Created demo outpass:', out._id.toString());
    } else {
      console.log('Demo outpass already exists:', existing._id.toString());
    }

    console.log('\nDemo accounts ready. Login using:');
    console.log('Parent ->', parentEmail, '/', parentPassword);
    console.log('Student ->', studentEmail, '/', studentPassword);

    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err);
    process.exit(1);
  }
})();
