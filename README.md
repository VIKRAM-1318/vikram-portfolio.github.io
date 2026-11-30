# Vikram R — Portfolio

Personal portfolio website for **Vikram R**, AI-Native Full Stack & IoT Engineer.
Static single-page site (HTML, CSS, vanilla JavaScript) served by GitHub Pages,
with an optional small Node.js backend that delivers the contact form by email.

- **Live site:** https://vikram-1318.github.io/vikram-portfolio.github.io/
- **Repo:** https://github.com/VIKRAM-1318/vikram-portfolio.github.io

## Project Overview

A one-page portfolio: hero with a typing effect and animated stats, About,
Technical Skills, seven featured projects, and a contact section. The contact
form posts to the optional backend (`server.js`); when no backend is
configured, the form falls back to opening the visitor's email client with a
pre-filled message, so the form never silently fails on the static site.

## Key Features

- Typing-effect hero subtitle, animated particle background, scroll-reveal cards.
- Animated counters (7+ projects shipped, 15+ technologies).
- Responsive layout with a mobile navigation menu (breakpoints at 968px / 768px).
- Contact form with client-side length checks and a `mailto:` fallback.
- Optional Express backend: `POST /api/contact` sends the message via Gmail
  (Nodemailer), `GET /api/health` health check, `GET /api/contact` usage note.
- Accessibility basics: labelled nav toggle, `prefers-reduced-motion` support,
  visible `:focus-visible` outlines, and a `<noscript>` fallback so content
  hidden for the scroll-reveal effect is still visible without JavaScript.

## Technology Stack

- Frontend: HTML5, CSS3 (custom properties, no framework), vanilla JavaScript.
- Backend (optional): Node.js, Express 4, Nodemailer 6, `cors`, `dotenv`.
- Fonts: Inter via Google Fonts. No build step for the site itself.
- Hosting: GitHub Pages (static files only — `server.js` is not run by Pages).

## Repository Structure

```
.
├── index.html            # Single-page site (hero, about, skills, projects, contact)
├── style.css             # All site styling, incl. responsive + reduced-motion rules
├── script.js             # Typing effect, nav, counters, particles, contact form
├── server.js             # Optional Express contact-form backend
├── package.json          # Backend dependencies and scripts
├── package-lock.json     # Backend lockfile
├── profile.png           # Hero portrait
├── vibehire-logo.png     # Logo shown on the VibeHire project card
├── VIKRAM-Resume.docx    # Downloadable resume (linked from the hero)
├── README.md
├── .env.example          # Backend configuration template (copy to .env)
├── .gitignore
└── tests/
    └── smoke_check.py    # Static checks (assets, secrets, hardening markers)
```

## Installation and Configuration

### View the site locally

No build step. From the repo root, serve the folder and open it:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Or open `index.html` directly in a browser.

### Run the optional contact backend

Requires Node.js 18+ and a Gmail **App Password**
(Google Account > Security > 2-Step Verification > App passwords).
Never put real credentials in the repo — use `.env`:

```bash
npm install
cp .env.example .env
# edit .env: EMAIL_USER, EMAIL_PASS, RECIPIENT_EMAIL, ALLOWED_ORIGINS
npm start
# server listens on $PORT (default 3000); GET /api/health to check it
```

To point the live site at a deployed backend, set
`window.PORTFOLIO_API_URL` to the backend origin before `script.js` loads,
for example in `index.html`:

```html
<script>window.PORTFOLIO_API_URL = 'https://your-backend.example.com';</script>
<script src="script.js"></script>
```

With no `PORTFOLIO_API_URL` set, the contact form uses the `mailto:` fallback.

## API Documentation

Base URL: the deployed backend (default `http://localhost:3000`).

| Method | Endpoint       | Description |
| ------ | -------------- | ----------- |
| POST   | `/api/contact` | Send a contact message. JSON body `{ name, email, message }`. Name ≤ 100 chars, email ≤ 254 chars, message ≤ 5000 chars. Returns `{ success: true, message }` on success, `400` on invalid input, `429` after 10 submissions per 15 minutes per IP, `500` if mail delivery fails. |
| GET    | `/api/health`  | `{ status: "OK", message: "Server is running" }` |
| GET    | `/api/contact` | Usage note (POST-only endpoint). |

## Testing

```bash
python3 tests/smoke_check.py   # static checks: assets exist, no secrets, hardening present
node --check server.js         # syntax check, backend
node --check script.js         # syntax check, frontend
npm test                       # runs the smoke checks
```

## Deployment

Pushing to the default branch publishes the static files via GitHub Pages at
https://vikram-1318.github.io/vikram-portfolio.github.io/ — no build step.
`server.js` is **not** executed by GitHub Pages; deploy it separately
(any Node host) if the contact form should send mail instead of using the
`mailto:` fallback. The committed `node_modules.zip` archive was removed;
dependencies are installed from `package.json` / `package-lock.json`.

## Security

- Credentials are read only from environment variables (`EMAIL_USER`,
  `EMAIL_PASS`); see `.env.example`. `.env` is git-ignored.
- Contact input is validated (email format, length caps), header newlines are
  stripped from the subject, and user text is HTML-escaped before it is put
  into the outgoing email, so a message cannot inject HTML into the mail.
- CORS is restricted to origins in `ALLOWED_ORIGINS` (default: local dev +
  the GitHub Pages site). The contact endpoint is rate-limited
  (10 requests / 15 minutes per IP) and JSON bodies are capped at 10 KB.
  Basic security headers (`X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, `Permissions-Policy`) are set without extra dependencies.
- No secrets were found in the tracked files during the 30 Nov 2026 pass.

## Limitations and Future Development

- The contact form cannot send mail from GitHub Pages alone — it needs the
  backend deployed, or it degrades to the visitor's email client.
- The resume is a `.docx` download; a PDF version would open more reliably.
- The seven project cards have no links to their repos or live demos.
- No analytics, no automated browser (end-to-end) test, and `npm audit` was
  not run in the 30 Nov 2026 pass — run it before merging dependency changes.
- The rate limiter is in-memory, so it does not share state across instances.
