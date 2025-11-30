// notification-service/server.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const app = express();

//--- Middleware dasar
app.use(cors());
app.use(express.json());

// (Opsional) Logger
app.use((req, res, next) => {
    console.log(`[NOTIF] ${req.method} ${req.url}`);
    next();
});

// Data in-memory (contoh notifikasi)
let notifications = [];

// Health check
app.get('/', (_req, res) => res.send('Notification Service OK'));

// GET list notifikasi milik user
app.get('/notifications', (req, res) => {
    // Ambil info user dari header yang dikirim oleh API Gateway
    const userId = req.headers['x-user-id'];
    const username = req.headers['x-user-username'];
    
    // Filter notifikasi berdasarkan user
    const userNotifs = notifications.filter(n => n.userId === userId);

    res.json({
        message: `Notifikasi untuk user: ${username}`,
        userId: userId,
        notifications: userNotifs
    });
});

// POST notifikasi baru (dipanggil oleh Order Service)
app.post('/notify', (req, res) => {
    const { userId, message, type } = req.body || {};

    if (!userId || !message) {
        return res.status(400).json({ message: 'userId dan message wajib' });
    }

    const newNotif = {
        id: notifications.length + 1,
        userId: String(userId),
        message,
        type: type || 'info',
        timestamp: new Date().toISOString()
    };

    notifications.push(newNotif);
    
    // Log di console (simulasi pengiriman email/push notif)
    console.log(`--- NEW NOTIFICATION --- [User ${userId}]: ${message}`);

    res.status(201).json({ message: 'Notifikasi diterima dan diproses', data: newNotif });
});

//--- Start server
const PORT = process.env.PORT || 5003;
app.listen(PORT, () => console.log(`Notification Service listening on http://localhost:${PORT}`));