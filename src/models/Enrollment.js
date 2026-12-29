const mongoose = require('mongoose');

const enrollmentSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    courseId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Course',
        required: true,
    },
    status: {
        type: String,
        enum: ['PENDING', 'APPROVED', 'REJECTED', 'REVOKED'],
        default: 'PENDING',
    },
    requestMessage: {
        type: String,
        default: null,
    },
    responseMessage: {
        type: String,
        default: null,
    },
    enrolledAt: {
        type: Date,
        default: Date.now,
    },
    reviewedBy: { type: String, default: null },
    reviewedAt: { type: Date, default: null },
    progress: {
        type: Number,
        default: 0,
        min: 0,
        max: 100,
    },
});

// Prevent duplicate enrollments
enrollmentSchema.index({ userId: 1, courseId: 1 }, { unique: true });
enrollmentSchema.index({ userId: 1, status: 1 });
enrollmentSchema.index({ courseId: 1, status: 1 });
enrollmentSchema.index({ status: 1, enrolledAt: -1 });

module.exports = mongoose.model('Enrollment', enrollmentSchema);