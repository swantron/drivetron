# Drivetron

Supervised driving log for teen drivers and their parents, served at **[drivetron.app](https://drivetron.app)**.
Supports each state listed in `STATES` (`src/states/index.ts`); each state's rules are data in `src/states/`, sourced from the
state's own pages and statutes, with a public page per state (`/<slug>`, e.g. `/montana`) and a comparison page at `/driving-hours-by-state`.

It started with Montana's GDL learner stage: hold the learner license for 6 months and log 50 supervised
hours, 10 of them at night (MCA 61-5-132), certified on MVD form 21-1600. The states point families at
separate apps per phone platform; this is one log the whole family shares from any phone.

Not affiliated with any state government or motor vehicle agency.

## What it does

- **One-tap drive timer.** Stored as a start timestamp in Firestore, so it survives a locked phone
  and shows on every family member's device.
- **Automatic day/night split.** Sunset to sunrise at the drive's location, computed on-device with
  `suncalc` from one coarse GPS fix (rounded to ~1 km).
- **Progress toward Montana's numbers.** Total and night hours, days left on the 6-month hold, pace,
  and a projected test-ready date, with a warning if that's after the learner license expires.
- **Conditions and skills tags,** with a "not practiced yet" list.
- **Past drives** can be entered by hand ("Save and add another" for copying a paper log in) and any drive edited (including a forgotten timer).
- **Hours driven before the log** can go in as totals (total, night, and the state's other kinds), at setup when the permit is two weeks old or more, or on the Family tab. They count toward the state's hours, head the printed log as one "Before this log" line naming who entered them, and don't use up the free hours. Not in states that cap what counts per day or week (Texas, North Carolina), where a lump sum can't be checked: there, past drives.
- **Printable log** laid out like the OPI practice driving log (Date / Conditions & Skills / Time /
  Initials, total, signature lines), plus a night column and the 21-1600 details.
- **Family sharing** via invite code: parents, other authorized adults, and the learners.
- **Multiple learners** (siblings) in one family log, each with their own permit date, progress, timer,
  and printable log. Each device remembers which learner it's showing.
- **Vehicles**: a family garage. Each drive records the car, defaulting to the one that learner used last.
- **Parent sign-off.** Drives a teen timed on their own phone wait for a supervising adult to confirm
  them (one at a time or all at once from Home); the printed log marks confirmed and unconfirmed drives.
- **Data export** from the Family tab: a spreadsheet (CSV) of every drive, or a JSON file of the whole log.
- **Offline.** An installable PWA with Firestore's persistent cache.

## Stack

Next.js 16 static export, Tailwind 4, Firebase Auth (Google, an emailed sign-in link, or anonymous until the log is saved) and Firestore, Serwist PWA.
Hosted as a second Firebase Hosting site (`drive-mt-services`) in the `mt-services-swantron` project,
at drivetron.app (www.drivetron.app and the original drive.mt.services redirect to it). Domains are
registered at Squarespace.

## Commands

- `npm run dev`: dev server
- `npm run build`: static export to `out/`, then each printable log's PDF and picture (`scripts/sheets.mjs`; needs Google Chrome)
- `npm test`: unit tests (night split, progress math)
- `npm run test:rules`: Firestore rules tests against the emulator (needs Java)
- `npm run lint`
- `npm run stats`: sign-ups, learners reaching the free-hours limit, and paid unlocks (counts only; uses your gcloud login; leaves out the test logs listed in `.env.local` as `STATS_TEST_LOGS=id,id`)
- `npm run traffic -- [days]`: page views by people and where they came from, sign-ups opened, and scans of the QR codes on printed logs (counts only; uses your gcloud login)

Local end-to-end against emulators:

```sh
firebase emulators:start --only auth,firestore --project demo-drivetron
NEXT_PUBLIC_FIREBASE_EMULATORS=1 NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-drivetron \
  NEXT_PUBLIC_FIREBASE_API_KEY=fake NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=localhost npm run dev
npm run seed:qa   # QA families, one or more per state (src/lib/qa.ts)
```

`/login` then lists the QA people as one-tap sign-ins, with what each family is set up to show (the
Texas daily and North Carolina weekly limits, Pennsylvania's bad-weather hours, a Montana hold ending tomorrow, drives waiting
for a parent's OK, and so on). The list only exists in emulator builds. Rerun `seed:qa` after restarting
the emulators or running `test:rules`, which clear them. Any other fake user: in the browser console,
`await __devSignIn("parent@test.dev", "Pat Parent")`.

## Data

```
families/{familyId}            learners{id: name/dob/permitDate/prior?}, vehicles{id: name}, memberUids,
                               members{uid: name/initials/role}, inviteCode
families/{familyId}/drives/{id} learnerId, vehicleId/vehicleName, startedAt, endedAt (null = timer running),
                               dayMinutes, nightMinutes, supervisor, tags, notes, manual, timesEdited,
                               syncedAt (server time the drive first arrived),
                               signedOff (a supervisor's confirmation: who, when, and the times it vouches for)
families/{familyId}/joinRequests/{uid}  name, initials, role, code, email (verified against the token)
invites/{code}                 { familyId }  (get-only lookup for joining)
families/{familyId}/unlocks/{learnerId}  sessionId, at  (paid unlock; written only by the webhook function)
payments/{checkoutSessionId}   familyId, learnerId, amount, matched  (server-only ledger)
```

All access control is in `firestore.rules`, with emulator tests in `rules-tests/`. The trust model:

- **Joining is approved.** An invite code only lets someone file a request (`families/{id}/joinRequests/{uid}`).
  The owner approves it and sets the role, seeing the requester's verified Google address. An owner
  can only add an account that has a pending request, so nobody can push a family onto a stranger's
  account. The owner can hand the log to another supervising adult, or delete it entirely.
- **Roles are owner-controlled.** Members edit their own name and initials but not their role.
- **Learners can't pad hours.** They can time drives live and tag them, but can't enter past drives,
  change a finished drive's times, edit or delete drives a parent logged, or change license dates.
  No drive may start or end in the future by the server's clock (10 minutes' slack for phone clocks).
- **Edits are visible.** Changing a finished drive's times sets a permanent `timesEdited` flag, and
  the printed log marks those drives (*) along with hand-entered ones (†). Timed vs. hand-entered is
  fixed at creation. A timer whose `syncedAt` is more than 15 minutes after its `startedAt` (started
  without signal, or backdated) is marked (‡).
- **Supervisors are real.** A drive's supervisor must be a current supervising adult in the family,
  under their current name.
- **Not covered by rules:** the day/night split is computed on the phone, so a learner's stop could
  label minutes as night. The parent reviews the log before certifying it.

Families created before multi-learner support stored one learner in top-level `learnerName` /
`learnerDob` / `permitDate`. On load these are copied into `learners.primary`, and the old fields
are kept so copies still running the old version keep working. Drives without a `learnerId` belong
to `primary`.

## Backups

Firestore point-in-time recovery is on (7 days of history, to the minute), plus a daily backup kept
7 days (`gcloud firestore backups schedules list --database='(default)'`). To restore, use
`gcloud firestore databases restore` into a new database, or a PITR read/export, then copy back what's needed.

## One-time setup (mt-services-swantron project)

1. Firestore: create the database (Native mode).
2. Authentication: enable the Google provider and Email/Password with **Email link (passwordless sign-in)**,
   and **Anonymous** (for "Start now, sign in later"), and add `drivetron.app` to authorized domains.
3. Register a web app, and put its config in the repo's Actions **variables** (`NEXT_PUBLIC_FIREBASE_*`).
4. Hosting: `firebase hosting:sites:create drive-mt-services`, then add the custom domains
   `drivetron.app` and `www.drivetron.app` (DNS records at the registrar).
5. Workload identity: allow this repo in the `github-oidc` provider's attribute condition, and give
   `github-action-deploy@` the Firebase Rules Admin role so it can deploy `firestore.rules`.

## Reminder email

`sendDriveReminders` (`functions/src/reminder.ts`, scheduled daily at 10:00 Mountain) sends one email to
the owner of a family log that has no drives 2 to 30 days after it was created, if the owner is a
supervising adult (never a teen). `reminders/{familyId}` records that it went (server-only: no rule
matches it), so each family gets it once. It sends through Resend as support@drivetron.app.

**Don't uninstall Resend in Vercel.** The Resend account was created through the Vercel Marketplace, and
uninstalling it there permanently deletes the account, including this domain and its key
(https://resend.com/docs/guides/vercel-marketplace-integration). Nothing runs on Vercel, but the Vercel
account has to stay open for these emails to send.

Setup, once:

1. In Resend, add the domain `drivetron.app` and put its DNS records (DKIM on `resend._domainkey`, and
   the MX and SPF records on `send`) in Squarespace DNS. Leave the root MX and SPF alone: they're the
   support@ forwarding. DMARC is strict (`adkim=s`), which Resend's DKIM on drivetron.app satisfies.
2. Create an API key with sending access only, and `firebase functions:secrets:set RESEND_API_KEY`.
3. For the first deploy set `REMINDER_TEST_TO` in `functions/.env.mt-services-swantron` to your own
   address: every reminder goes there instead and none is recorded. Deploy
   (`firebase deploy --only functions:sendDriveReminders`), run it from Cloud Scheduler (Force run),
   check the emails, then empty `REMINDER_TEST_TO` and deploy again.

## Payments ("free to start")

Each learner's first 10 hours are free; then a one-time unlock (`src/lib/pricing.ts`). Logs created
before `FREE_FOREVER_BEFORE` stay free. The gate is in the app, since rules can't add up drives;
logged drives always stay viewable and printable, and a running timer can always be stopped.

Flow: the unlock button opens a Stripe Payment Link with `client_reference_id=<familyId>-<learnerId>`
(and remembers the learner on that device). Stripe calls `stripeWebhook` (`functions/src/index.ts`,
logic in `webhook.ts`), which checks the signature, the Payment Link id, the amount and the reference,
then writes `families/{fid}/unlocks/{learnerId}` and a `payments/{sessionId}` record. Clients can never
write either. Stripe sends the buyer back to `/home?unlocked=1`, which follows the unlock until it lands.

Monitoring: Stripe emails on webhook delivery failures (Settings → Communication preferences → API).
A Cloud Monitoring alert policy, "Drivetron: stripeWebhook error", emails support@ on any ERROR log from
the function, e.g. `Paid checkout for a missing family or learner` (a `payments` record with
`matched: false`: refund it in Stripe, or write the unlock by hand).

Turning it on:

1. Firebase: upgrade the project to Blaze, and set a budget alert (Billing → Budgets).
2. Stripe: create a product "Drivetron unlock" ($9.99, one-time) and a Payment Link for it. Set the
   link's confirmation to redirect to `https://drivetron.app/home`. Put its `plink_…` id in
   `functions/.env.mt-services-swantron`.
3. Stripe → Developers → Webhooks: add an endpoint at the function's URL for
   `checkout.session.completed` and `checkout.session.async_payment_succeeded`, then store its
   signing secret: `firebase functions:secrets:set STRIPE_WEBHOOK_SECRET --project mt-services-swantron`.
4. Deploy the function by hand (CI only builds it): `firebase deploy --only functions --project mt-services-swantron`.
   The first deploy enables the APIs it needs; the function URL is printed at the end.
5. Test with Stripe's test mode first (a test Payment Link and test webhook secret), then switch both to live.
6. Set the repo variable `NEXT_PUBLIC_STRIPE_PAYMENT_LINK` to the link's `https://buy.stripe.com/…` URL and
   set `FREE_FOREVER_BEFORE` to the launch date. Until that variable is set there's no paywall anywhere.

Live since Nov 17, 2026 (`FREE_FOREVER_BEFORE` = Nov 18 UTC). The function is in live mode: to test again with
the sandbox, swap `STRIPE_PAYMENT_LINK_ID` and the signing secret back, redeploy, then restore both.

### Google Play Billing (the Android app)

Play's payments policy means the Play app sells the unlock through Google Play only (never Stripe, a price
from `PRICE_LABEL`, or a pointer to the website). In the Play app (`usePlayApp()`) the unlock card asks Play
for the price through the Digital Goods API (`src/lib/playBilling.ts`) and buys with a `PaymentRequest`
for `https://play.google.com/billing`. The purchase token goes to the `verifyPlayPurchase` callable
function (`functions/src/index.ts`, logic in `play.ts`, tests in `src/utils/__tests__/play.test.ts`).
It checks the caller is a supervising adult in the family, checks the token with the Play Developer API,
writes the same `families/{fid}/unlocks/{learnerId}` plus `payments/play-<sha256 of token>` (`source:
"play"`, `livemode: false` for a license tester), then consumes the purchase so another teen can be
unlocked later. A purchase paid but never confirmed (app closed mid-way) stays unconsumed in Play, and the
unlock card retries it for the learner that phone remembers buying for. Without Play Billing (the WebView
fallback on phones without Chrome) the card says it can't be bought there. Refunds: Play Console → Order
management. A refunded Play purchase doesn't lock the learner again (nor does a Stripe one).

Turning it on (Android app version code 4 adds Play Billing to the wrapper):

1. Play Console → Monetize with Play → Products → One-time products: create `learner_unlock` ("Unlock a
   teen's driving log", $9.99) and activate it. Needs a payments profile.
2. Google Cloud: enable the Google Play Android Developer API in `mt-services-swantron`.
3. Play Console → Users and permissions: invite the functions' service account
   `622256087543-compute@developer.gserviceaccount.com` with, for Drivetron, "View financial data" and
   "Manage orders and subscriptions". It can take a day to take effect.
4. Deploy: `firebase deploy --only functions:verifyPlayPurchase --project mt-services-swantron`.
5. Play Console → Settings → License testing: add the testers' Gmail addresses; their purchases aren't
   charged. Test on an internal testing track before production.
6. Data safety: Financial info → Purchase history: collected, not shared, for app functionality.
