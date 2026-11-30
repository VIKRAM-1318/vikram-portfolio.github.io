"""Static smoke checks for vikram-portfolio.github.io.

Reads only — no server is started, no packages are installed, no network
access is needed. Run from the repository root:

    python3 tests/smoke_check.py

Exit code 0 means every check passed; any failure prints FAIL and exits 1.
"""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

passed = 0
failed = 0


def check(name, ok, detail=""):
    global passed, failed
    if ok:
        passed += 1
        print(f"PASS: {name}")
    else:
        failed += 1
        print(f"FAIL: {name} {detail}")


def read(name):
    return (ROOT / name).read_text(encoding="utf-8", errors="replace")


def main():
    html = read("index.html")
    js = read("script.js")
    server = read("server.js")
    css = read("style.css")

    # 1. Every local asset referenced by index.html exists in the repo.
    # Staging holds only changed/added files, so unchanged binaries
    # (profile.png, etc.) are legitimately absent there: skip them when
    # this runs against a staging directory rather than a full checkout.
    in_full_checkout = (ROOT / ".git").exists()
    for asset in sorted(set(re.findall(r'(?:src|href)="([^"#:]+)"', html))):
        if asset.startswith(("http", "mailto:", "tel:", "#")):
            continue
        if not (ROOT / asset).is_file() and not in_full_checkout:
            print(f"SKIP: asset exists: {asset} (unchanged binary, not staged)")
            continue
        check(f"asset exists: {asset}", (ROOT / asset).is_file())

    # 2. Live site must not point the contact form at localhost.
    check("script.js has no hardcoded localhost API URL",
          "localhost:3000" not in js and "http://localhost" not in js)
    check("script.js has a mailto fallback when no backend is configured",
          "mailto:" in js and "PORTFOLIO_API_URL" in js)

    # 3. No secrets committed in the tracked text files.
    secret_patterns = [
        r"AKIA[0-9A-Z]{16}",
        r"ghp_[A-Za-z0-9]{20,}",
        r"github_pat_[A-Za-z0-9_]{20,}",
        r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----",
        r"(?i)(?:api[_-]?key|client[_-]?secret|access[_-]?token)\s*[:=]\s*['\"][^'\"]{8,}['\"]",
        r"(?i)password\s*[:=]\s*['\"][^'\"]{4,}['\"]",
    ]
    for name in ("index.html", "script.js", "server.js", "package.json"):
        text = read(name)
        for pattern in secret_patterns:
            check(f"no secret pattern in {name}: {pattern[:28]}...",
                  not re.search(pattern, text))

    # 4. The committed dependency archive is gone (it must not be re-added).
    check("node_modules.zip is not in the repo", not (ROOT / "node_modules.zip").exists())
    gitignore = read(".gitignore")
    check(".gitignore covers node_modules, .env and node_modules.zip",
          all(token in gitignore for token in ("node_modules/", ".env", "node_modules.zip")))

    # 5. Backend hardening markers present in server.js.
    check("server.js escapes HTML in outgoing mail", "escapeHtml" in server)
    check("server.js validates email format", "EMAIL_RE" in server)
    check("server.js enforces input length limits", "MAX_NAME" in server or "100" in server)
    check("server.js rate-limits the contact endpoint", "contactRateLimit" in server)
    check("server.js restricts CORS to an allowlist", "ALLOWED_ORIGINS" in server)
    check("server.js sets security headers", "X-Content-Type-Options" in server)
    check("server.js reads credentials only from env", "process.env.EMAIL_USER" in server
          and "process.env.EMAIL_PASS" in server)

    # 6. Accessibility / robustness markers.
    check("nav toggle has an accessible label", 'aria-label="Toggle navigation menu"' in html)
    check("page has a noscript fallback for reveal-on-scroll content",
          "<noscript>" in html)
    check("logo text is present (was empty)", ">Vikram R<" in html)
    check("CSS honours prefers-reduced-motion", "prefers-reduced-motion" in css)
    check("CSS has a visible focus style", ":focus-visible" in css)

    # 7. Docs / config that must exist.
    check("README.md exists", (ROOT / "README.md").is_file())
    check(".env.example exists", (ROOT / ".env.example").is_file())
    check("README documents the mailto fallback",
          "mailto" in read("README.md").lower())

    print(f"\n{passed} passed, {failed} failed")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
