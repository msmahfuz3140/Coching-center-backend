const jwt = require('jsonwebtoken');

const authMiddleware = (req, res, next) => {
    try {
        const token = req.headers.authorization?.split(' ')[1];

        if (!token) {
            return res.status(401).json({ message: 'No token provided' });
        }

        if (!process.env.JWT_SECRET) {
            return res.status(500).json({ message: 'Server auth is not configured' });
        }
        const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
        req.user = decoded;
        next();
    } catch (error) {
        res.status(401).json({ message: 'Invalid or expired token' });
    }
};

const adminMiddleware = (req, res, next) => {
    if (req.user?.role !== 'ADMIN' && req.user?.role !== 'superadmin') {
        return res.status(403).json({ message: 'Admin access required' });
    }
    next();
};

module.exports = { authMiddleware, adminMiddleware };
