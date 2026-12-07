# FiscAIWatch: AI-Based Budget Utilization Monitoring System

A web application that tracks government budget allocations against actual spending, calculates utilization live, and raises alerts when spending looks wrong. Built with the MEAN stack (MongoDB, Express, Angular, Node.js). The Express server also serves the compiled Angular app, so one deployment gives one live link.

**Live demo:** https://budget-monitor-p2be.onrender.com
<<<<<<< HEAD
**Login Credentials:**
**Login as the finance officer:** Email: Raghu@fiscaiwatch.gov.in Password: Raghu@123
**Login as a dept head:** Email: def.head@fiscaiwatch.gov.in Password: Shanti@123
=======
Login as Finance Officer:
1. Email: finance@fiscaiwatch.gov.in
2. Password: Raghu@123
>>>>>>> bcab424457c8adda9d5547717e20c0fb06f197e9

## What it does

- Tracks budget allocations (annual or quarterly) and expenditure per department.
- Calculates utilization live and compares it with how much of the budget period has elapsed.
- A rule-based detection engine raises alerts for:
  - **Under-utilization**: less than 40% spent after 70% of the period (the brief's example).
  - **Overspending**: warning at 90% used, critical above 100%.
  - **Deviation**: spending more than 25 points ahead of the calendar.
  - **Spike**: a payment more than 3 standard deviations above the budget's own history, or a month 2.5 times the average of earlier months.
  - **Inactivity**: no payment for 45 days while money remains.
- All thresholds are editable by an Admin on the Detection rules page and are checked for sensible limits.
- Dashboard with bar, doughnut and line charts and a spend-against-time board. Each bar is green, orange or red according to the detection rules.
- Alerts workflow (acknowledge, resolve), department summary reports as PDF or CSV, an audit log, and an admin area for users, departments and rules.
- Every expenditure gets a voucher number. If none is typed, one is created in the form `VCH/<department code>/<financial year>/<serial>`.

The detection is rule-based and statistical. It is not machine learning.

## Roles (enforced on the server, not just hidden in the UI)

Follows the brief: "Admin creates budget allocation; Departments record expenditures".

| Capability | Admin | Finance Officer | Department Head |
|---|---|---|---|
| See data | all departments | all departments | own department only |
| Allocate funds (create / edit budgets) | yes | no | no |
| Delete budget (also removes its payments and alerts) | yes | no | no |
| Record expenditure | no | no | own department's budgets only |
| Edit expenditure (fix a mistake) | no | no | own department only |
| Delete expenditure | yes | no | own department only |
| Acknowledge alerts | yes | yes | own department's alerts |
| Resolve alerts / run checks | yes | yes | no |
| Change detection rules | yes | view only | no |
| Users, departments, audit log | yes | no | no |

The Finance Officer is the monitoring role: it sees every department, handles alerts and downloads reports. `backend/test/permissions.test.js` checks this table against the real routes.

## Account rules

- **Email:** every address ends in `@fiscaiwatch.gov.in`. A Department Head's address must be `<department code>.head@fiscaiwatch.gov.in`, for example `mod.head@fiscaiwatch.gov.in`.
- **Password:** a capital letter, then lowercase letters (at least two), then one special character (`@ # $ % & * ! ?`), then at least three digits. Example: `Xyz@123`.
- Both rules are checked in the form and again on the server. Passwords are stored as one-way hashes.

## Run it locally

You need Node 20 or newer and a MongoDB (local, or a free Atlas M0 cluster).

```bash
# 1. API
cd backend
cp .env.example .env        # then edit .env, see below
npm install
npm run seed -- --reset     # loads the data described below
npm run dev                 # http://localhost:5000

# 2. Angular (second terminal)
cd frontend
npm install
npm start                   # http://localhost:4200, /api is proxied to :5000
```

In `backend/.env` set:

```
MONGODB_URI=<your MongoDB connection string>
JWT_SECRET=<a long random string>
SEED_PASSWORD=<a private password that follows the password rule>
```

The seed refuses to run without `SEED_PASSWORD`. Never commit `.env`; it is listed in `.gitignore`.

The seed creates `admin@fiscaiwatch.gov.in`, `finance@fiscaiwatch.gov.in`, and one Department Head per ministry (for example `mjs.head@fiscaiwatch.gov.in`). They all use the `SEED_PASSWORD` you chose. Change these passwords from the People page before sharing the live link.

## Tests

```bash
cd backend && npm test
```

Twenty-one tests cover utilization maths, rounding at the 100% boundary, each detection rule, custom thresholds, that the seed data reproduces the intended alerts to the rupee, the role permission table, and the email and password rules.

## Deploy (Render, free tier)

1. Create a free MongoDB Atlas cluster. Under Network Access allow `0.0.0.0/0` (Render's free tier has no fixed address). Create a database user and copy the connection string, adding a database name such as `/fiscaiwatch`.
2. Push this folder to a GitHub repository.
3. In Render choose **New > Blueprint**, pick the repository (it reads `render.yaml`), and set `MONGODB_URI` and `JWT_SECRET` as environment variables.
4. After the first deploy, load the data once from your own machine, pointing at Atlas. In PowerShell:
   ```powershell
   cd backend
   $env:MONGODB_URI="<your Atlas connection string>"
   $env:SEED_PASSWORD="<your private password>"
   npm run seed -- --reset
   ```
5. Open `https://<your-service>.onrender.com/api/health`. It should report the database as up. Then sign in with the admin account.

Notes: the free tier sleeps after inactivity, so the first load can take about 30 seconds. Uploaded vouchers are stored on the instance's disk and are lost on redeploy. For permanent storage, switch the upload handler to S3 or GridFS.

## About the data

- **Real:** the 13 ministry allocations are the Union Budget 2026-27 Budget Estimates from the Expenditure Budget, as tabulated by [PRS Legislative Research](https://prsindia.org/files/budget/budget_parliament/2026/Analysis_of_Expenditure_2026-27.pdf). The 2024-25 actuals, 2025-26 budget and revised estimates are kept in `backend/seed/data.js`. Check the figures against [indiabudget.gov.in](https://www.indiabudget.gov.in).
- **Modelled:** public sources publish annual ministry totals, not individual payments. The seeded transactions are generated by a fixed formula, with no random numbers, so each ministry's spend to date is a chosen share of its real allocation. Every one is labelled "Simulated entry". The shares are demo assumptions, not published utilization figures. If you have real transaction-level data, enter it on the Expenditure page or replace `backend/seed/generate.js`.
- Under-utilization uses the brief's "after 70% of time" rule, so it will not fire on a 2026-27 annual budget until about 11 December 2026. To see it sooner, seed with a later date: `npm run seed -- --reset --as-of=2027-01-15`.
- The alerts shown after seeding depend on the date you seed. Seed shortly before you demo.
