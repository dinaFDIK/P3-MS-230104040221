// api-gateaway/server.js
require("dotenv").config();
const express = require('express');
const cors = require('cors');
const http = require('http');
const axios = require('axios');
const { createProxyMiddleware } = require('http-proxy-middleware');

const app = express();
app.use(cors());
app.use(express.json());

// Logger
app.use((req, res, next) => {
    console.log(`[GW] ${req.method} ${req.url}`);
    next();
});

const keepAliveAgent = new http.Agent({ keepAlive: true });

// Targets (URL Service lain)
const AUTH_URL = process.env.AUTH_URL || 'http://localhost:4001';
const PRODUCT_URL = process.env.PRODUCT_URL || 'http://localhost:5001';
const ORDER_URL = process.env.ORDER_URL || 'http://localhost:5002';
const NOTIF_URL = process.env.NOTIF_URL || 'http://localhost:5003';

const axiosAuth = axios.create({ baseURL: AUTH_URL, timeout: 12000, httpAgent: keepAliveAgent, validateStatus: () => true });
const axiosProd = axios.create({ baseURL: PRODUCT_URL, timeout: 15000, httpAgent: keepAliveAgent, validateStatus: () => true });
const axiosOrder = axios.create({ baseURL: ORDER_URL, timeout: 15000, httpAgent: keepAliveAgent, validateStatus: () => true });
const axiosNotif = axios.create({ baseURL: NOTIF_URL, timeout: 15000, httpAgent: keepAliveAgent, validateStatus: () => true });


//===== Helper proxy options (INI YANG HILANG) *****
function buildProxyOptions(target, pathRewrite) {
    return {
        target,
        changeOrigin: true,
        xfwd: true,
        agent: keepAliveAgent,
        pathRewrite,
        proxyTimeout: 10000,
        timeout: 12000,
        onProxyReq(proxyReq, req) {
            if (req.body && typeof req.body === 'object' && ['POST', 'PUT', "PATCH"].includes(req.method)) {
                const body = JSON.stringify(req.body);
                proxyReq.setHeader("Content-Type", 'application/json');
                proxyReq.setHeader("Content-Length", Buffer.byteLength(body));
                proxyReq.write(body);
            }
        },
        onError(err, req, res) {
            console.error('[GW:proxy] ERROR', err.code || err.message);
            if (!res.headersSent) res.status(502).json({ message: "Upstream error", error: err.code || err.message });
        },
    };
}

//===== Health Check =====
app.get('/', (req, res) => res.send("API Gateway OK (MS1-MS7)"));


//===== AUTH SERVICE (4001) =====
app.post('/auth/login', createProxyMiddleware(buildProxyOptions(AUTH_URL, { '^/auth': "" })));
app.get('/auth/verify', createProxyMiddleware(buildProxyOptions(AUTH_URL, { '^/auth': "" })));

// Middleware untuk memverifikasi token dan menyisipkan header identitas
async function authVerify(req, res, next) {
    const auth = req.headers.authorization;

    if (!auth || !auth.startsWith('Bearer')) {
        return res.status(401).json({ message: 'Authorization Bearer <token> wajib' });
    }

    try {
        const r = await axiosAuth.get('/verify', { headers: { Authorization: auth } });
        if (r.status >= 200 && r.status < 300) {
            const user = r.data?.user || r.data || {};
            req.user = user;

            // MENYISIPKAN HEADER IDENTITAS UNTUK SERVICE DI BELAKANG
            if (user.id) req.headers['x-user-id'] = String(user.id);
            if (user.username) req.headers['x-user-username'] = String(user.username);
            if (user.role) req.headers['x-user-role'] = String(user.role);

            return next();
        }
        return res.status(401).json({ message: 'Token tidak valid', detail: r.data });
    } catch (e) {
        return res.status(401).json({ message: 'Auth verify gagal', error: e.message });
    }
}

//===== PRODUCT SERVICE (5001) =====
app.use('/api/products', authVerify, createProxyMiddleware(
    buildProxyOptions(PRODUCT_URL, { '^/api': "" })
));


//===== ORDER SERVICE (5002) - POST DITANGANIN MANUAL (MS6) =====
app.post("/api/orders", authVerify, async (req, res) => {
    try {
        // AXIOS MANUAL: Order Service butuh header identitas
        const r = await axiosOrder.post('/orders', req.body, {
            headers: {
                "Content-Type": 'application/json',
                Authorization: req.headers.authorization || "",
                // PENTING: Meneruskan header identitas yang sudah disisipkan oleh authVerify
                'x-user-id': req.headers['x-user-id'] || "",
                'x-user-role': req.headers['x-user-role'] || "",
                'x-user-username': req.headers['x-user-username'] || "",
            }
        });
        return res.status(r.status).json(r.data);
    } catch (e) {
        const status = e.response?.status || 502;
        return res.status(502).json({ message: 'Create order via gateway gagal', error: e.response?.data || e.message, code: status });
    }
});

// GET/PUT/DELETE orders (sisanya menggunakan proxy)
app.use('/api/orders', authVerify, createProxyMiddleware(
    buildProxyOptions(ORDER_URL, { '^/api': "" })
));


//===== NOTIFICATION SERVICE (5003) - (MS7) =====
app.use('/api/notifications', authVerify, createProxyMiddleware(
    buildProxyOptions(NOTIF_URL, { '^/api': "" })
));


//===== 404 & Error handler =====
app.use((req, res) => res.status(404).json({ message: 'Route tidak ditemukan di API Gateway', path: req.originalUrl }));
app.use((err, req, res, next) => {
    console.error('[GW] Internal Error:', err);
    if (!res.headersSent) res.status(500).json({ message: 'Kesalahan internal API Gateway', error: err.message || String(err) });
});


//===== Start server =====
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`API Gateway listening on http://localhost:${PORT}`));