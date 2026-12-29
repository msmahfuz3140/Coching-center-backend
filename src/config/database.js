const mongoose = require('mongoose');


const connectDB = async () => {
    if (mongoose.connection.readyState >= 1) {
        return;
    }
    try {
        const uri = process.env.MONGODB_URI;
        if (!uri) {
            throw new Error('MONGODB_URI environment variable is not set');
        }
        const dbName = process.env.DB_NAME || 'coching_center';
        await mongoose.connect(uri, {
            dbName,
            maxPoolSize: 10,
            serverSelectionTimeoutMS: 10000,
        });
        console.log('MongoDB connected');
    } catch (error) {
        console.error('MongoDB connection failed:', error.message);
        if (!process.env.VERCEL) {
            process.exit(1);
        }
    }
};

module.exports = connectDB;

