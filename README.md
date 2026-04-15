# ₲ GrantCoin Exchange

A fake crypto exchange for learning about the dangers of scammy crypto platforms. Runs 100% locally via Docker.

---

## 🚀 Quick Start

```bash
docker compose up --build
```

Then open:
- **Exchange:** http://localhost:3000
- **API docs:** http://localhost:8000/docs

---

## 👤 First-Time Setup

### 1. Register accounts
Go to http://localhost:3000/register — each user gets **$10,000 paper USD** to start.

### 2. Make yourself an admin
The **first registered user** needs to be promoted to admin via the API directly (one-time only):

```bash
# Option A — use the FastAPI swagger UI:
# Go to http://localhost:8000/docs
# POST /auth/register to create your account
# POST /auth/login to get your token
# Authorize with the token, then run:
# POST /admin/make-admin with {"username": "your_username"}
# ^ This will 403 since no admin exists yet.
```

To bootstrap the very first admin, use this one-liner:

```bash
docker compose exec db psql -U grantcoin -d grantcoin \
  -c "UPDATE users SET is_admin = true WHERE username = 'YOUR_USERNAME';"
```

Replace `YOUR_USERNAME` with your registered username. After that, all admin promotion can be done from the Admin Panel UI.

---

## 🎛 Admin Panel Features

Once you're an admin, visit **/admin** or click **Admin Panel** in the nav.

### Price Manipulation
- **Quick action buttons** — Rug Pull, Crash -90%, Dump -50%, Moon +200%, 10x, 100x
- **Custom price** — set any exact USD price
- Volume auto-calculates to look realistic, or set it manually
- Every price change is recorded as a chart data point

### Wallet Control
- Set any user's USD or GTC balance to any value
- Great for staging dramatic scenarios ("watch your balance drain in a rug pull")

### User Management
- See all registered users, their balances, roles, and freeze status
- Promote any user to admin
- **Freeze / Suspend** any account with a preset or custom reason

### Account Freezing
- Select any user and hit "Suspend Account" — they immediately see a full-screen lock notice
- Preset reasons: KYC hold, suspicious activity, AML compliance, regulatory review
- Frozen users can't trade or withdraw — great for showing "account seizure" scams
- Unfreeze at any time

---

## 💡 Scenarios to Demo

| Scenario | How to Do It |
|---|---|
| **Rug pull** | Let friends buy in, then hit "Rug Pull 💀" — price → $0.0001 |
| **Pump & dump** | Set price to 100x, friends buy at ATH, then crash -90% |
| **Advance-fee scam** | Have a friend try "Withdraw to Bank" — they hit a fake tax verification fee wall |
| **Account seizure** | Freeze a user after they've made gains — show the "contact support" horror |
| **Exit scam** | Set all user wallets to $0 and GTC to 0 |
| **Slow bleed** | Gradually dump -10% every few minutes |

---

## 🔄 Database Reset (required if upgrading from older version)

The schema now includes `is_frozen`, `freeze_reason`, and a `withdrawals` table. If you have an existing database, reset it:

```bash
docker compose down -v
docker compose up --build
```

---

## 🏗 Architecture

```
frontend (React)  →  port 3000
backend (FastAPI)  →  port 8000
database (PostgreSQL)  →  internal only
```

All data persists in a Docker volume (`pgdata`). To reset everything:

```bash
docker compose down -v
docker compose up --build
```

---

## ⚠️ Educational Note

This platform demonstrates real scam mechanics used in fraudulent crypto exchanges:
- Fake volume / market cap numbers
- Admin-controlled price manipulation
- Unrealistic promotional claims ("40,000% returns!", "Goldman Sachs insider tip!")
- Fake security badges ("SOC2 certified", "funds are SAFU", "insured up to $500k")
- Fake ATH and trading history
- FOMO notifications ("Michael T. just bought 50,000 GTC!")
- Live fake whale activity feed and viewer counts
- Flash sale countdowns (fake urgency)
- **Advance-fee / tax verification fraud** on withdrawals
- **Account freeze / seizure** with compliance-sounding language

**None of this is real money. This is for local educational use only.**
