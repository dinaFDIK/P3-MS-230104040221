// auth-service/server.js
require('dotenv').config();
const express = require('express');
const jwt = require('jsonwebtoken');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// 3. Simulasi data user
const users = [
    { id: 1, username: 'mhs1', password: '123456', role: 'student' },
    { id: 2, username: 'admin1', password: 'admin', role: 'admin' },
];

// Health check
app.get('/', (req, res) => res.send('Auth Service OK'));

// POST /login
app.post('/login', (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({ message: 'Username dan Password wajib diisi' });
        }

        const user = users.find(u => u.username === username && u.password === password);

        if (!user) {
            return res.status(401).json({ message: 'Login gagal, username atau password salah' });
        }

        // ⭐ Pengecekan Kritis: Harus ada JWT_SECRET ⭐
        if (!process.env.JWT_SECRET) {
            // Ini akan memicu error jika .env tidak dimuat
            console.error("[AUTH] JWT_SECRET tidak terdefinisi di .env");
            return res.status(500).json({ message: 'Konfigurasi JWT_SECRET belum di-set di .env' });
        }
        // ⭐ Akhir Pengecekan Kritis ⭐

        // payload: data yang akan dimasukkan ke token
        const payload = { sub: user.id, username: user.username, role: user.role };

        const token = jwt.sign(
            payload,
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || '1h' }
        );

        res.json({
            message: 'Login sukses',
            token,
            expiresIn: process.env.JWT_EXPIRES_IN || '1h'
        });
    } catch (e) {
        console.error('[AUTH:/login] error:', e);
        return res.status(500).json({ message: 'Gagal membuat token', error: e.message });
    }
});

// GET /verify
app.get('/verify', (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ message: 'Header Authorization: Bearer <token> wajib' });
    }

    const token = authHeader.split(' ')[1];

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        res.json({ valid: true, user: decoded }); // Mengembalikan payload yang sudah diverifikasi
    } catch (err) {
        res.status(401).json({ valid: false, message: 'Token tidak valid atau kadaluarsa', error: err.message });
    }
});


const PORT = process.env.PORT || 4001;
app.listen(PORT, () => console.log(`Auth Service listening on http://localhost:${PORT}`));