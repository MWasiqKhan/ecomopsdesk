# OpsLedger

The daily operations app for the EcomAuto and EcomDigitz teams: brands → platforms → clients,
with calendars for listings, orders, buyer replies and refunds, budgets, remarks, and PDF reports.

Hosting: **Vercel**. Database: **Neon Postgres**, connected through the Vercel Marketplace. The app uses `OPS_DATABASE_URL` when set, otherwise `DATABASE_URL`.

---

## Deploy on Vercel (once)

1. **Put the code on GitHub** (a private repository) and import it in Vercel
   (*Add New → Project*). Framework: Next.js, no settings to change. Node.js 24.
2. **Add the database:** in the Vercel project open *Storage → Create Database → Neon* (or
   *Marketplace → Neon*) and connect it to this project for Production, Preview and Development.
   This adds `DATABASE_URL` automatically. Tables are created by the app on first use.
3. **Add the encryption key:** on your computer run `npm run new-key`, copy the printed value and add it in
   *Settings → Environment Variables* as **`OPS_SECRET_KEY`** (all environments).
   **Keep a private copy. Never change it** after clients are saved, or their stored passwords can no longer be read.
4. **Optional:** `NEXT_PUBLIC_OPS_TZ` (default `Asia/Karachi`) decides what "today" is;
   `OPS_PUBLIC_URL` (e.g. `https://ops.yourdomain.com`) fixes the address used in invite links.
5. **Redeploy** so the variables take effect.

## Create the developer account (once, from your computer)

Developer accounts can only be made from the command line, never from the website.

```bash
npm install
npm i -g vercel
vercel link              # choose this project
vercel env pull .env.local
npm run setup -- --name "Your Name" --email you@example.com --password "a long password 123"
```

Then open the site, sign in, invite people under **Team & access**, and appoint the owner.

---

## Roles

| Role | Can do |
| --- | --- |
| **Developer** | Everything. Appoints or changes the owner. Made only with `npm run setup`. Nobody can change or turn off this account from the website. |
| **Owner** | Exactly one. Invites people, changes Admin/Team roles, turns accounts off, makes password reset links, sees the activity log, and transfers ownership. Plus everything an Admin can do. |
| **Admin** | Adds, edits and deletes clients, sees client passwords and VPS logins, clears days. Plus all daily work. |
| **Team** | Fills in listings, orders, buyer replies, refunds and remarks, downloads reports. Client passwords and VPS logins stay hidden, also in reports. |

- **No public sign-up.** People join only with an invite link made under **Team & access**. Each link works once
  and expires (1–14 days). A link can be locked to one email address.
- **Ownership** can only be handed on by the owner (password + typing `TRANSFER`); the old owner becomes an Admin.
  The developer can also appoint an owner. Nobody can make themselves the owner, and the database itself refuses a second owner.
- **Turning an account off** signs that person out on every device at once.
- Five wrong passwords in 15 minutes lock that email for 15 minutes.
- Sign-ins, access changes, client changes, deletions and report downloads are written to **Activity**.

## Security notes

- User passwords are hashed with scrypt. Client store passwords and VPS logins are encrypted with AES-256-GCM
  using `OPS_SECRET_KEY`, so they are unreadable in the database itself.
- Sessions are random tokens in an httpOnly, secure cookie; the database stores only their SHA-256.
- Order cards: only the card name and last 4 digits are accepted. Full card numbers are refused.

## Backups

Neon keeps its own history (point-in-time restore in the Neon dashboard). For a copy on your computer:

```bash
vercel env pull .env.local
npm run backup
```

This writes every table to `backups/ops-<date>.json`. Client passwords stay encrypted in that file.

## If someone is locked out

The owner can make a **Reset link** for any Admin or Team member under **Team & access**.
For the developer or owner, from your computer (after `vercel env pull .env.local`):

```bash
npm run reset-password -- --email someone@example.com --password "new password 123"
```

## Local development

`vercel env pull .env.local`, then `npm run dev`. For throwaway tests without touching the real database,
set `DATABASE_URL=pglite:./.pgtest` and any `OPS_SECRET_KEY` from `npm run new-key`.

## Renaming the app or changing logos

- App name: `APP_NAME` in `lib/config.ts`.
- Brand logos: put the PNG in `public/img/` and set `logo` for the brand in `lib/config.ts`
  (EcomDigitz currently shows a text wordmark until its logo is added).
