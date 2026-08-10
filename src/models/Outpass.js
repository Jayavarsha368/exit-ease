const mongoose = require('mongoose');

const outpassSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  leaveType: {
    type: String,
    enum: ['home', 'medical', 'personal', 'emergency', 'other'],
    required: true,
  },
  reason: { type: String, required: true, trim: true },
  destination: { type: String, required: true },
  fromDate: { type: Date, required: true },
  toDate: { type: Date, required: true },

  // Denormalized student snapshot (captured at submission time)
  studentName: { type: String },
  studentRollNumber: { type: String },
  studentRoom: { type: String },
  studentEmail: { type: String },
  studentPhone: { type: String },
  studentParentEmail: { type: String },
  studentParentPhone: { type: String },

  staffStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending',
  },
  staffRemarks: { type: String },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: { type: Date },

  parentStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending',
  },
  parentRemarks: { type: String },
  parentApprovedAt: { type: Date },

  status: {
    type: String,
    enum: ['pending', 'staff_approved', 'fully_approved', 'rejected'],
    default: 'pending',
  },

  qrCode: { type: String },
  qrToken: { type: String, unique: true, sparse: true },

  exitTime: { type: Date },
  entryTime: { type: Date },
  scannedByExit: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  scannedByEntry: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

module.exports = mongoose.model('Outpass', outpassSchema);
