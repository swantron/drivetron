# Drivetron for Android (Google Play)

A Trusted Web Activity: a thin Android wrapper that opens https://drivetron.app full screen in
Chrome. All the app's code is the website; this project only holds the wrapper. Package
`app.drivetron`, launch URL `/home?source=play`. Generated with Bubblewrap (`@bubblewrap/core`
1.24.1) from `twa-manifest.json`; regenerate with Bubblewrap rather than editing the Gradle files
by hand, except `targetSdkVersion`, which Play requires to be 36 for new apps (the template said 35),
and the `INTERNET` permission in `AndroidManifest.xml` (below). When `bubblewrap build` asks to
regenerate the project, answer no, or both get lost.

**Phones without Chrome.** Play rejected version code 2 on 2026-12-09 under Broken Functionality
("Your app doesn't open or load"). It used `fallbackType: "customtabs"`, so on a phone with Chrome
disabled or missing it showed "This app is unavailable because Chrome is blocked" and never opened
(reproduced on an Android 15 emulator with `pm disable-user com.android.chrome`). Since version
code 3 it uses `fallbackType: "webview"`: without a Trusted Web Activity browser, the app opens in
Android System WebView instead. A WebView does its own networking, so the manifest needs `INTERNET`
(without it, `net::ERR_CACHE_MISS`). Google blocks its sign-in inside WebViews (the popup left a blank
screen), so the login page hides "Sign in with Google" there and opens the email form
(`useAndroidWebView()` in `src/lib/platform.ts`). Test both paths before each release: with Chrome,
then with Chrome disabled.

**Play Billing.** Since version code 4 the wrapper carries Bubblewrap's `playBilling` feature, added by
hand: the `com.google.androidbrowserhelper:billing` dependency, `PaymentActivity` and `PaymentService`
in the manifest, and the `DigitalGoodsRequestHandler` in `DelegationService.java`. The site's side is in
README "Google Play Billing". It only works through Chrome (not the WebView fallback).

## How the Play app differs from the website

Google Play's payments policy doesn't let the app sell the $9.99 unlock through Stripe, or point
people to buy it elsewhere. So inside the Play app (detected in `src/lib/platform.ts`) the price,
the "Unlock" checkout and the About page's pricing section are hidden; a learner past the free hours
sees that unlocking "isn't available in the Android app". A parent can still unlock from the website
or an iPhone, and the unlock applies on every phone, including this app.

The Play app also asks a supervising adult once, after 5 finished drives, for a Google Play rating
(`RatePlay` on home; "Not now" or rating hides it for good on that phone). Play ranks listings largely by
ratings. Keep the ask the same for everyone, good or bad, and never offer anything for a rating: both are
against Play's policy.

## Before the first release (in order)

1. **D-U-N-S number** (done: assigned 2026-12-03). Organization accounts skip the 12-tester closed
   test that new personal accounts need.
2. **Play Console organization account** (done 2026-12-04: the existing swantron account was converted,
   verified with the IRS CP575 EIN letter; the Montana assumed-name report was rejected as not an accepted document).
3. **Account deletion** (done): in the app via Family tab → "Delete my account", and on the web at
   https://drivetron.app/delete-account, which is the URL for Play Console's "Delete account URL" field.
4. **Upload key** (done 2026-12-03; SHA-256
   `77:12:D7:C4:9B:91:D4:C6:40:F3:1D:35:DB:EE:3E:C7:44:EF:9A:62:32:C6:D4:44:16:95:01:FC:AB:6F:62:60`,
   keystore and passwords in the password manager). Run it yourself so the passwords never leave your machine, and save the keystore
   and both passwords in your password manager. Losing it means asking Google to reset the upload key.
   ```sh
   cd android
   keytool -genkeypair -v -keystore drivetron-upload.keystore -alias upload \
     -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=swantron, L=Bozeman, ST=Montana, C=US"
   keytool -list -v -keystore drivetron-upload.keystore -alias upload   # note the SHA-256 fingerprint
   ```
5. **Build tooling**: JDK 17 and the Android SDK (`npx @bubblewrap/cli doctor` offers to install
   both; the SDK asks you to accept Google's license).
6. **Build the bundle**: `npx @bubblewrap/cli build` in this folder → `app-release-bundle.aab`.
7. **Create the app** in Play Console, turn on Play App Signing, upload the bundle to the internal
   testing track (done 2026-12-04: app id 4974063809977564179, versionCode 2 saved as a draft internal release).
8. **Digital Asset Links**: copy the *app signing key* SHA-256 from Play Console → Test and release →
   App integrity, plus the upload key's, into `public/.well-known/assetlinks.json` (below), push, and
   check https://drivetron.app/.well-known/assetlinks.json. Without it the app shows a browser address
   bar. Hosting serves `.well-known/` (firebase.json no longer ignores dot-folders).
   ```json
   [{
     "relation": ["delegate_permission/common.handle_all_urls"],
     "target": {
       "namespace": "android_app",
       "package_name": "app.drivetron",
       "sha256_cert_fingerprints": ["<play app signing SHA-256>", "<upload key SHA-256>"]
     }
   }]
   ```
9. **Store listing, Data safety and content rating** (drafts below), then promote to production.
10. **Once Play approves it**, open the listing logged out to make sure it's public, then set
    `PLAY_LISTED = true` in `src/lib/site.ts` and deploy. That shows "On Android? Get it on Google
    Play" under the Start buttons on the home and state pages, and on the About page for Android phones.

Version bumps: raise `appVersionCode` (and `appVersionName`) in `twa-manifest.json`, then
`npx @bubblewrap/cli update` and `build`. When `build` asks to regenerate the project, answering yes
also bumps the version code and asks for a "versionName": give a version like `1.0.1`, not the app's
name. Answer no if the project is already up to date. Most changes need no new Android release at all: the app is
the website, so a web deploy updates it.

## Play review sign-in

Reviewers can't create accounts or open an emailed link, so they get one password account:
`review@drivetron.app` (`REVIEW_EMAIL` in `src/lib/firebase/auth.ts`). Typing that address in "Sign in with
email" shows a password field instead of sending a link. It needs Email/Password turned on in Firebase
Authentication; the account is added by hand in the Firebase console (password in the password manager and in
Play Console → App content → Sign in details). `npm run seed:review -- <uid>` writes its made-up family
(`families/playReview`, unlocked, skipped by `npm run stats`); rerun it to reset the log. Password accounts
aren't verified, so a join request from one carries no email (firestore.rules).

## Store listing (draft)

- **App name:** Drivetron: Teen Driving Log
- **Short description (80):** Supervised driving log for teen permit practice hours, day and night, any state.
  (Approved and live 2026-12-28, to add "supervised" and "practice hours"; before that:
  "Teen driving log for permit hours: day & night, your state's rules, every phone.")
- **Category:** Education (alternative: Auto & Vehicles). **Contact:** support@drivetron.app.
  **Privacy policy:** https://drivetron.app/privacy
- **Full description** (paste without the `> ` marks; about 3,800 of the 4,000 characters; live
  since 2026-12-28). The first version was rejected on
  2026-12-07 under the Misleading Claims policy ("Missing Source Link for Government Information"): Play wants the
  official source for every state's rules in the description, and the not-a-government disclaimer up front. Keep both
  when editing it, and add a state's agency here when adding a state. In the app, `OfficialSource` shows the same next
  to the requirements (home and setup), and the Log tab lists every source.

  > Drivetron is not a government app. It is not affiliated with, endorsed by, or approved by any state government or motor vehicle agency. It is an independent practice log; confirm current requirements with your state.
  >
  > Drivetron is a supervised driving log for teens with a learner's permit, shared by the whole family. Log practice driving hours, day and night, toward what your state requires before the next license: 50 hours in most states, and from 20 to 100 in most of the others. Parents and your teen each use their own phone, Android or iPhone, and see the same log.
  >
  > Log every practice drive
  > • One tap to start and stop. The timer keeps running if the phone locks, and shows on every family phone.
  > • Night driving hours are counted for you, from sunset and sunrise where you drove, using your state's definition of night.
  > • Taking lessons? Add your teen's driving instructor. They don't need the app, and you confirm each lesson afterward.
  > • Works offline and syncs when you're back in coverage.
  >
  > See how close your teen is
  > • Progress toward your state's day and night hours and how long the permit must be held, with a projected test-ready date.
  > • Built around each state's own teen driving rules, for all 50 states and Washington, DC.
  >
  > Hours a parent can sign for
  > • Drives your teen times on their own phone wait for your OK, and the log shows which you confirmed.
  > • Teens can time their own drives but can't type in past ones or stretch the times, and anything edited afterward is marked.
  >
  > Print your driving log
  > • A printable driving log with totals and signature lines, or download it all as a spreadsheet.
  > • Totals ready for the form a parent signs, such as Georgia's DDS-7, Pennsylvania's DL-180C or Florida's HSMV 71143.
  >
  > What it costs
  > Each teen's first 10 hours of logged driving are free. After that, one in-app purchase per teen unlocks the rest of their log for the whole family. No subscription and no ads. You can always view and print what you've logged.
  >
  > Official sources for the state requirements in the app (the app's Log tab links to each state's specific pages and forms):
  > Alabama: https://alea.gov
  > Alaska: https://akleg.gov
  > Arizona: https://azdot.gov
  > Arkansas: https://dfa.arkansas.gov
  > California: https://dmv.ca.gov
  > Colorado: https://dmv.colorado.gov
  > Connecticut: https://portal.ct.gov/dmv
  > Delaware: https://delcode.delaware.gov
  > Florida: https://flhsmv.gov
  > Georgia: https://dds.georgia.gov
  > Hawaii: https://capitol.hawaii.gov
  > Idaho: https://itd.idaho.gov
  > Illinois: https://ilga.gov
  > Indiana: https://in.gov/bmv
  > Iowa: https://iowadot.gov
  > Kansas: https://ksrevenue.gov
  > Kentucky: https://legislature.ky.gov
  > Louisiana: https://expresslane.dps.louisiana.gov
  > Maine: https://legislature.maine.gov
  > Maryland: https://mva.maryland.gov
  > Massachusetts: https://mass.gov/rmv
  > Michigan: https://michigan.gov/sos
  > Minnesota: https://revisor.mn.gov
  > Mississippi: https://www.driverservicebureau.dps.ms.gov
  > Missouri: https://dor.mo.gov
  > Montana: https://mvdmt.gov
  > Nebraska: https://dmv.nebraska.gov
  > Nevada: https://dmv.nv.gov
  > New Hampshire: https://dmv.nh.gov
  > New Jersey: https://nj.gov/mvc
  > New Mexico: https://mvd.newmexico.gov
  > New York: https://dmv.ny.gov
  > North Carolina: https://ncdot.gov/dmv
  > North Dakota: https://dot.nd.gov
  > Ohio: https://bmv.ohio.gov
  > Oklahoma: https://oklahoma.gov
  > Oregon: https://oregon.gov/odot/dmv
  > Pennsylvania: https://pa.gov/agencies/penndot
  > Rhode Island: https://dmv.ri.gov
  > South Carolina: https://dmv.sc.gov
  > South Dakota: https://sdlegislature.gov
  > Tennessee: https://tn.gov/safety
  > Texas: https://dps.texas.gov
  > Utah: https://le.utah.gov
  > Vermont: https://legislature.vermont.gov
  > Virginia: https://www.dmv.virginia.gov
  > Washington: https://leg.wa.gov
  > Washington, DC: https://dmv.dc.gov
  > West Virginia: https://dmv.wv.gov
  > Wisconsin: https://wisconsindot.gov
  > Wyoming: https://dot.state.wy.us

- **Graphics** (in `store-assets/`): icon 512×512 (`store_icon.png`), feature graphic 1024×500
  (`feature-graphic.png`), and six 1080×1920 phone screenshots (`phone-*.png`) taken on the emulator
  build from a made-up demo family (the Riveras), never a real one. Retake them when the UI changes.

## Data safety (draft answers, from the privacy policy)

- **Collected:** name, email address, user IDs (account); approximate location (one reading per drive,
  rounded to about 1 km, for sunset times); other user-generated content (drives, notes, learner
  details including date of birth); purchase history (unlocks bought through Google Play). All for app
  functionality and account management.
- **Shared with third parties:** no. **Encrypted in transit:** yes. **Deletion:** users can request
  deletion in the app or at https://drivetron.app/delete-account; the family owner can delete the whole log in the app.
- **No ads**, no analytics SDKs.

## Content rating and audience

Target audience 13 and up (teens with learner permits, and their parents); not designed for children
under 13, so Google Play's Families policy doesn't apply. No user-to-user public content: a family log
is private to its members.
