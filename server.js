require('dotenv').config();
const express = require('express');
const cors = require('cors');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3000;
const RECIPIENT_EMAIL = process.env.RECIPIENT_EMAIL || 'rv367629@gmail.com';

// Input limits (mirrored by the client-side form in script.js)
const MAX_NAME = 100;
const MAX_EMAIL = 254;
const MAX_MESSAGE = 5000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// --- Security headers (no extra dependency) ---
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
});

// --- CORS allowlist (was: unrestricted cors()) ---
// Comma-separated origins, e.g. http://localhost:3000,https://vikram-1318.github.io
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:3000,https://vikram-1318.github.io')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
app.use(cors({
    origin: (origin, cb) => {
        // Same-origin / non-browser requests carry no Origin header; allow them.
        if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
        return cb(new Error('Not allowed by CORS'));
    }
}));

// Cap body size so a single request cannot flood the mailer.
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// --- Simple in-memory rate limit for the contact endpoint ---
// 10 submissions per 15 minutes per IP. In-memory only: it does not share
// state across instances, which is fine for a single-process contact form.
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX = 10;
const rateLimitHits = new Map(); // ip -> { count, resetAt }
function contactRateLimit(req, res, next) {
    const now = Date.now();
    const key = req.ip || 'unknown';
    let entry = rateLimitHits.get(key);
    if (!entry || now > entry.resetAt) {
        entry = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
        rateLimitHits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > RATE_LIMIT_MAX) {
        return res.status(429).json({
            success: false,
            message: 'Too many messages. Please try again in a few minutes.'
        });
    }
    next();
}

// --- Input sanitising helpers ---
// Escape user text before it is interpolated into the HTML email body,
// so a message cannot inject markup into the recipient's mail client.
function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

// Strip CR/LF so a name can never smuggle extra mail headers into the subject.
function cleanHeader(value) {
    return String(value).replace(/[\r\n]+/g, ' ').trim();
}

// Create transporter for sending emails.
// Credentials come only from the environment (.env); never hardcode them.
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS // Use App Password, not regular password
    }
});

// Verify transporter connection (skipped when credentials are not configured,
// e.g. when the health endpoint is all that is needed).
if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
    transporter.verify((error, success) => {
        if (error) {
            console.log('Email server connection failed:', error.message);
            console.log('Please check your EMAIL_USER and EMAIL_PASS in .env file');
        } else {
            console.log('Email server is ready to send messages');
        }
    });
} else {
    console.log('EMAIL_USER / EMAIL_PASS not set — contact form will fail to send until .env is configured.');
}

// Contact form endpoint
app.post('/api/contact', contactRateLimit, async (req, res) => {
    const { name, email, message } = req.body || {};

    // Validate input: presence, types, email format, and length caps.
    if (typeof name !== 'string' || typeof email !== 'string' || typeof message !== 'string'
        || !name.trim() || !email.trim() || !message.trim()) {
        return res.status(400).json({
            success: false,
            message: 'Please provide name, email, and message'
        });
    }
    const cleanName = cleanHeader(name).slice(0, MAX_NAME);
    const cleanEmail = email.trim();
    const cleanMessage = message.trim();
    if (cleanName.length > MAX_NAME || cleanEmail.length > MAX_EMAIL
        || cleanMessage.length > MAX_MESSAGE || !EMAIL_RE.test(cleanEmail)) {
        return res.status(400).json({
            success: false,
            message: 'Please provide a valid name, email, and message (message under 5000 characters)'
        });
    }

    // Email content — every user value is escaped before entering the HTML.
    const mailOptions = {
        from: `"Portfolio Contact" <${process.env.EMAIL_USER}>`,
        to: RECIPIENT_EMAIL,
        replyTo: cleanEmail,
        subject: `New Portfolio Message from ${cleanName}`,
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); border-radius: 10px;">
                <div style="background: white; padding: 30px; border-radius: 8px;">
                    <h2 style="color: #667eea; margin-top: 0;">📧 New Contact Form Submission</h2>
                    <hr style="border: none; border-top: 2px solid #eee; margin: 20px 0;">

                    <div style="margin-bottom: 15px;">
                        <strong style="color: #333;">👤 Name:</strong>
                        <p style="margin: 5px 0; color: #555;">${escapeHtml(cleanName)}</p>
                    </div>

                    <div style="margin-bottom: 15px;">
                        <strong style="color: #333;">📮 Email:</strong>
                        <p style="margin: 5px 0; color: #555;"><a href="mailto:${escapeHtml(cleanEmail)}" style="color: #667eea;">${escapeHtml(cleanEmail)}</a></p>
                    </div>

                    <div style="margin-bottom: 15px;">
                        <strong style="color: #333;">💬 Message:</strong>
                        <div style="background: #f8f9fa; padding: 15px; border-radius: 5px; margin-top: 5px; color: #555; border-left: 4px solid #667eea;">
                            ${escapeHtml(cleanMessage).replace(/\n/g, '<br>')}
                        </div>
                    </div>

                    <hr style="border: none; border-top: 2px solid #eee; margin: 20px 0;">
                    <p style="color: #888; font-size: 12px; text-align: center;">
                        This message was sent from your portfolio contact form.<br>
                        Sent at: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                    </p>
                </div>
            </div>
        `,
        text: `
New Contact Form Submission

Name: ${cleanName}
Email: ${cleanEmail}
Message: ${cleanMessage}

Sent at: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
        `
    };

    try {
        await transporter.sendMail(mailOptions);
        // Log delivery only — never log the sender's name, email, or message.
        console.log('Email sent successfully via contact form');
        res.status(200).json({
            success: true,
            message: 'Message sent successfully! I will get back to you soon.'
        });
    } catch (error) {
        console.error('Error sending email:', error.message);
        res.status(500).json({
            success: false,
            message: 'Failed to send message. Please try again later.'
        });
    }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', message: 'Server is running' });
});

// Info endpoint for /api/contact GET requests
app.get('/api/contact', (req, res) => {
    res.json({
        message: 'This endpoint accepts POST requests only. Please use the contact form on the portfolio website.',
        usage: 'POST /api/contact with JSON body: { name, email, message }'
    });
});

// 404 for anything else
app.use((req, res) => {
    res.status(404).json({ success: false, message: 'Not found' });
});

// Central error handler (e.g. malformed JSON, CORS rejection)
app.use((err, req, res, next) => {
    if (err && err.type === 'entity.parse.failed') {
        return res.status(400).json({ success: false, message: 'Invalid JSON body' });
    }
    if (err && err.message === 'Not allowed by CORS') {
        return res.status(403).json({ success: false, message: 'Not allowed by CORS' });
    }
    console.error('Unhandled error:', err && err.message);
    res.status(500).json({ success: false, message: 'Internal server error' });
});

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`);
        console.log(`Contact form endpoint: http://localhost:${PORT}/api/contact`);
    });
}

module.exports = app;
