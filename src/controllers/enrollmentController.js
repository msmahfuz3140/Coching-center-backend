const mongoose = require('mongoose');
const Enrollment = require('../models/Enrollment');
const Course = require('../models/Course');
const User = require('../models/User');

// @desc    Request enrollment in a course
// @route   POST /api/enrollments
// @access  Private
exports.requestEnrollment = async (req, res) => {
    try {
        const { courseId, requestMessage } = req.body || {};
        const userId = req.user.id;
        if (!mongoose.isValidObjectId(courseId)) {
            return res.status(400).json({ error: 'Valid courseId is required' });
        }

        // Check if course exists
        const course = await Course.findById(courseId);
        if (!course) {
            return res.status(404).json({ error: 'Course not found' });
        }

        const existing = await Enrollment.findOne({ userId, courseId });
        if (existing) {
            if (existing.status === 'APPROVED') {
                return res.status(400).json({ error: 'You are already enrolled in this course' });
            }
            if (existing.status === 'PENDING') {
                return res.status(400).json({ error: 'You already have a pending enrollment request for this course' });
            }
            // REJECTED / REVOKED may re-request. Guarded so a concurrent admin
            // approval is never overwritten back to PENDING.
            const updated = await Enrollment.findOneAndUpdate(
                { _id: existing._id, status: existing.status },
                { $set: { status: 'PENDING', requestMessage: requestMessage?.slice(0, 1000) || null, responseMessage: null, reviewedBy: null, reviewedAt: null } },
                { new: true }
            );
            if (!updated) return res.status(409).json({ error: 'Enrollment was just updated. Refresh and try again.' });
            return res.json({ message: 'Enrollment request sent successfully', enrollment: updated });
        }

        const enrollment = await Enrollment.create({
            userId,
            courseId,
            status: 'PENDING',
            requestMessage: requestMessage?.slice(0, 1000) || null,
        });

        res.status(201).json({
            message: 'Enrollment request sent successfully',
            enrollment
        });
    } catch (error) {
        console.error('Request enrollment error:', error);
        res.status(500).json({ error: 'Failed to request enrollment' });
    }
};

// @desc    Get my enrollments
// @route   GET /api/enrollments
// @access  Private
exports.getMyEnrollments = async (req, res) => {
    try {
        const userId = req.user.id;
        const limit = Math.min(200, Math.max(1, parseInt(req.query.limit) || 100));
        const enrollments = await Enrollment.find({ userId })
            .populate('courseId', 'title slug category thumbnail price')
            .sort({ enrolledAt: -1 })
            .limit(limit)
            .lean();

        res.json(enrollments);
    } catch (error) {
        console.error('Get enrollments error:', error);
        res.status(500).json({ error: 'Failed to fetch enrollments' });
    }
};

// @desc    Update enrollment
// @route   PATCH /api/enrollments
// @access  Private
exports.updateEnrollment = async (req, res) => {
    try {
        const { enrollmentId } = req.body;
        const userId = req.user.id;

        const enrollment = await Enrollment.findOne({ _id: enrollmentId, userId });
        if (!enrollment) {
            return res.status(404).json({ error: 'Enrollment not found' });
        }

        // SECURITY: allowlist only. Previously $set: req.body let a student
        // set their own status to APPROVED (self-approval / mass assignment).
        const updates = {};
        if (req.body.progress !== undefined) {
            const progress = Number(req.body.progress);
            if (!Number.isFinite(progress) || progress < 0 || progress > 100) {
                return res.status(400).json({ error: 'progress must be between 0 and 100' });
            }
            if (enrollment.status !== 'APPROVED') {
                return res.status(403).json({ error: 'Progress can only be updated for approved enrollments' });
            }
            updates.progress = progress;
        }
        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ error: 'No updatable fields provided' });
        }
        const updated = await Enrollment.findByIdAndUpdate(
            enrollmentId,
            { $set: updates },
            { new: true }
        );

        res.json(updated);
    } catch (error) {
        console.error('Update enrollment error:', error);
        res.status(500).json({ error: 'Failed to update enrollment' });
    }
};

// @desc    Get all enrollments (Admin)
// @route   GET /api/admin/enrollments
// @access  Private/Admin
exports.getAllEnrollments = async (req, res) => {
    try {
        const { status } = req.query;
        let query = {};
        if (status) {
            if (!['PENDING', 'APPROVED', 'REJECTED', 'REVOKED'].includes(status)) {
                return res.status(400).json({ error: 'Invalid status filter' });
            }
            query.status = status;
        }
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.min(500, Math.max(1, parseInt(req.query.limit) || 200));

        const enrollments = await Enrollment.find(query)
            .populate('userId', 'name email')
            .populate('courseId', 'title category')
            .sort({ enrolledAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean();

        res.json(enrollments);
    } catch (error) {
        console.error('Get all enrollments error:', error);
        res.status(500).json({ error: 'Failed to fetch enrollments' });
    }
};

// @desc    Update enrollment status (Admin)
// @route   PATCH /api/admin/enrollments
// @access  Private/Admin
exports.updateEnrollmentStatus = async (req, res) => {
    try {
        const { enrollmentId, status, responseMessage } = req.body || {};
        if (!['APPROVED', 'REJECTED', 'REVOKED'].includes(status)) {
            return res.status(400).json({ error: 'Status must be APPROVED, REJECTED or REVOKED' });
        }
        const enrollment = await Enrollment.findById(enrollmentId);
        if (!enrollment) {
            return res.status(404).json({ error: 'Enrollment not found' });
        }
        const allowed = {
            PENDING: ['APPROVED', 'REJECTED'],
            APPROVED: ['REVOKED'],
            REJECTED: ['APPROVED'],
            REVOKED: ['APPROVED'],
        }[enrollment.status] || [];
        if (enrollment.status !== status && !allowed.includes(status)) {
            return res.status(409).json({ error: `Cannot change enrollment from ${enrollment.status} to ${status}` });
        }
        const updated = await Enrollment.findOneAndUpdate(
            { _id: enrollmentId, status: enrollment.status },
            { $set: { status, responseMessage: responseMessage?.slice(0, 1000) ?? enrollment.responseMessage, reviewedBy: req.user.id, reviewedAt: new Date() } },
            { new: true }
        );
        if (!updated) return res.status(409).json({ error: 'Enrollment was just changed. Refresh and try again.' });
        enrollment.status = updated.status;

        res.json({
            message: `Enrollment ${status.toLowerCase()} successfully`,
            enrollment
        });
    } catch (error) {
        console.error('Update enrollment status error:', error);
        res.status(500).json({ error: 'Failed to update enrollment status' });
    }
};

// @desc    Delete enrollment (Admin)
// @route   DELETE /api/admin/enrollments
// @access  Private/Admin
exports.deleteEnrollment = async (req, res) => {
    try {
        const { id } = req.query;
        const enrollment = await Enrollment.findById(id);
        if (!enrollment) return res.status(404).json({ error: 'Enrollment not found' });
        if (enrollment.status === 'APPROVED') {
            // Revoke instead of destroying the record/history.
            enrollment.status = 'REVOKED';
            enrollment.reviewedBy = req.user.id;
            enrollment.reviewedAt = new Date();
            await enrollment.save();
            return res.json({ message: 'Enrollment access revoked', enrollment, revoked: true });
        }
        await Enrollment.findByIdAndDelete(id);
        res.json({ message: 'Enrollment deleted successfully', revoked: false });
    } catch (error) {
        console.error('Delete enrollment error:', error);
        res.status(500).json({ error: 'Failed to delete enrollment' });
    }
};