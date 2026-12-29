const User = require('../models/User');
const Enrollment = require('../models/Enrollment');
const Course = require('../models/Course');

// @desc    Get current user profile
// @route   GET /api/users/me
// @access  Private
exports.getMe = async (req, res) => {
    try {
        const user = await User.findById(req.user.id).select('-password');
        res.json(user);
    } catch (error) {
        console.error('Get user error:', error);
        res.status(500).json({ error: 'Failed to fetch user' });
    }
};

// @desc    Update current user profile
// @route   PATCH /api/users/me
// @access  Private
exports.updateMe = async (req, res) => {
    try {
        const { name, image } = req.body || {};
        const user = await User.findById(req.user.id);
        if (!user) return res.status(404).json({ error: 'User not found' });

        // Email/role/blocked status are not self-service editable (IDOR /
        // privilege-escalation guard); only name and image are.
        if (typeof name === 'string' && name.trim()) user.name = name.trim().slice(0, 120);
        if (image !== undefined) user.image = typeof image === 'string' ? image.slice(0, 2048) : null;

        await user.save();

        res.json({
            message: 'Profile updated successfully',
            user
        });
    } catch (error) {
        console.error('Update user error:', error);
        res.status(500).json({ error: 'Failed to update profile' });
    }
};

// @desc    Get all users (Admin)
// @route   GET /api/admin/users
// @access  Private/Admin
exports.getAllUsers = async (req, res) => {
    try {
        const { role } = req.query;
        let query = { email: { $ne: 'asif@gmail.com' } };
        if (role) query.role = role;

        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.min(500, Math.max(1, parseInt(req.query.limit) || 200));
        const [users, total] = await Promise.all([
            User.find(query).select('-password').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
            User.countDocuments(query),
        ]);

        res.json({ success: true, users, total, page, limit });
    } catch (error) {
        console.error('Get all users error:', error);
        res.status(500).json({ error: 'Failed to fetch users' });
    }
};

// @desc    Update user (Admin)
// @route   PATCH /api/admin/users
// @access  Private/Admin
exports.updateUser = async (req, res) => {
    try {
        const { userId, role, isBlocked } = req.body;

        const user = await User.findById(userId);
        if (!user || user.email === 'asif@gmail.com') {
            return res.status(404).json({ error: 'User not found' });
        }

        if (String(userId) === String(req.user.id) && (isBlocked === true || (role && role !== req.user.role))) {
            return res.status(400).json({ error: 'You cannot block or demote your own account' });
        }
        if (role) {
            if (!['ADMIN', 'STUDENT', 'superadmin'].includes(role)) {
                return res.status(400).json({ error: 'Invalid role' });
            }
            user.role = role;
        }
        if (isBlocked !== undefined) user.isBlocked = Boolean(isBlocked);

        await user.save();

        res.json({
            message: 'User updated successfully',
            user
        });
    } catch (error) {
        console.error('Update user error:', error);
        res.status(500).json({ error: 'Failed to update user' });
    }
};

// @desc    Delete user (Admin)
// @route   DELETE /api/admin/users
// @access  Private/Admin
exports.deleteUser = async (req, res) => {
    try {
        const { userId } = req.query;

        const user = await User.findById(userId);
        if (!user || user.email === 'asif@gmail.com') {
            return res.status(404).json({ error: 'User not found' });
        }

        await User.findByIdAndDelete(userId);
        res.json({ message: 'User deleted successfully' });
    } catch (error) {
        console.error('Delete user error:', error);
        res.status(500).json({ error: 'Failed to delete user' });
    }
};