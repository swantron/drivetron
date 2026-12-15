import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { defineInt, defineSecret, defineString } from "firebase-functions/params";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { GoogleAuth } from "google-auth-library";
import { handlePlayPurchase, PLAY_PACKAGE, PLAY_PRODUCT_ID, type PlayApi, type PlayPurchase, type PlayStore } from "./play.js";
import { sendReminders, type ReminderFamily, type ReminderStore, type Send } from "./reminder.js";
import { handleWebhook, type UnlockStore } from "./webhook.js";

initializeApp();

const webhookSecret = defineSecret("STRIPE_WEBHOOK_SECRET");
/** The Payment Link's id (plink_…), so other sales on the Stripe account are ignored */
const paymentLinkId = defineString("STRIPE_PAYMENT_LINK_ID");
const priceCents = defineInt("UNLOCK_PRICE_CENTS");

/** Firestore behind the webhook's store interface */
const firestoreStore: UnlockStore = {
  async getFamily(familyId) {
    const snap = await getFirestore().doc(`families/${familyId}`).get();
    return { exists: snap.exists, learners: snap.get("learners"), learnerName: snap.get("learnerName") };
  },
  async record(sessionId, payment, unlock) {
    const db = getFirestore();
    const batch = db.batch();
    batch.set(db.doc(`payments/${sessionId}`), { ...payment, at: FieldValue.serverTimestamp() });
    if (unlock) {
      batch.set(db.doc(`families/${payment.familyId}/unlocks/${payment.learnerId}`), {
        sessionId,
        at: FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
  },
};

/**
 * Stripe → unlock. On a paid Checkout Session from the unlock Payment Link, writes
 * families/{fid}/unlocks/{learnerId}, which only this function can write (see firestore.rules).
 * Every session it acts on is also recorded in payments/{sessionId} for reconciliation and refunds.
 * The logic is in webhook.ts.
 */
export const stripeWebhook = onRequest(
  { secrets: [webhookSecret], region: "us-central1", maxInstances: 2, memory: "256MiB", invoker: "public" },
  async (req, res) => {
    const { status, body } = await handleWebhook(
      { method: req.method, rawBody: req.rawBody?.toString("utf8") ?? "", signature: req.get("stripe-signature") },
      {
        secret: webhookSecret.value(),
        nowS: Math.floor(Date.now() / 1000),
        expected: { paymentLinkId: paymentLinkId.value(), priceCents: priceCents.value() },
      },
      firestoreStore,
      logger
    );
    res.status(status).send(body);
  }
);

/** Firestore behind the Play purchase handler's store interface */
const playStore: PlayStore = {
  async getFamily(familyId) {
    const snap = await getFirestore().doc(`families/${familyId}`).get();
    return {
      exists: snap.exists,
      learners: snap.get("learners"),
      learnerName: snap.get("learnerName"),
      members: snap.get("members"),
    };
  },
  async getPurchase(key) {
    const snap = await getFirestore().doc(`payments/${key}`).get();
    return snap.exists ? { familyId: snap.get("familyId"), learnerId: snap.get("learnerId") } : null;
  },
  async record(key, payment) {
    const db = getFirestore();
    const batch = db.batch();
    batch.set(db.doc(`payments/${key}`), { ...payment, at: FieldValue.serverTimestamp() });
    batch.set(db.doc(`families/${payment.familyId}/unlocks/${payment.learnerId}`), {
      sessionId: key,
      at: FieldValue.serverTimestamp(),
    });
    await batch.commit();
  },
};

/**
 * The Play Developer API, as this function's service account. That account has to be invited in
 * Play Console (Users and permissions) with "View financial data" and "Manage orders and
 * subscriptions"; see README "Payments".
 */
const playAuth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/androidpublisher"] });
const playBase = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PLAY_PACKAGE}/purchases/products`;
const playApi: PlayApi = {
  async get(productId, token) {
    const client = await playAuth.getClient();
    try {
      const res = await client.request<PlayPurchase>({ url: `${playBase}/${productId}/tokens/${encodeURIComponent(token)}` });
      return res.data;
    } catch (e) {
      // Play answers an unknown or malformed token with 400 or 404
      const status = (e as { response?: { status?: number } }).response?.status;
      if (status === 400 || status === 404) return null;
      throw e;
    }
  },
  async consume(productId, token) {
    const client = await playAuth.getClient();
    await client.request({ url: `${playBase}/${productId}/tokens/${encodeURIComponent(token)}:consume`, method: "POST" });
  },
};

/**
 * Google Play app → unlock. Called by a signed-in supervising adult with the purchase token Play
 * returned; replies { result } with a PlayResult. Logic in play.ts.
 */
export const verifyPlayPurchase = onCall(
  { region: "us-central1", maxInstances: 2, memory: "256MiB", enforceAppCheck: true },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first");
    const data = (request.data ?? {}) as Record<string, unknown>;
    try {
      const result = await handlePlayPurchase(
        {
          uid: request.auth.uid,
          purchaseToken: data.purchaseToken,
          familyId: data.familyId,
          learnerId: data.learnerId,
          retryOnly: data.retryOnly,
        },
        { productId: PLAY_PRODUCT_ID, priceCents: priceCents.value(), currency: "USD" },
        playStore,
        playApi,
        logger
      );
      return { result };
    } catch (e) {
      // Play or Firestore failed: the app keeps the purchase and tries again
      logger.error("Failed to verify Play purchase", { error: String(e) });
      throw new HttpsError("unavailable", "Try again");
    }
  }
);

const resendKey = defineSecret("RESEND_API_KEY");
/** When set (functions/.env), every reminder goes to this address instead, and nothing is recorded */
const reminderTestTo = defineString("REMINDER_TEST_TO", { default: "" });
const FROM = "Drivetron <support@drivetron.app>";

/** Firestore and Auth behind the reminder's store interface. reminders/{familyId} is server-only (no rule matches it). */
const reminderStore: ReminderStore = {
  async familiesCreatedSince(since) {
    const snap = await getFirestore().collection("families").where("createdAt", ">=", since).get();
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReminderFamily, "id">) }));
  },
  async hasDrives(familyId) {
    const snap = await getFirestore().collection(`families/${familyId}/drives`).limit(1).get();
    return !snap.empty;
  },
  async claim(familyId) {
    try {
      await getFirestore().doc(`reminders/${familyId}`).create({ at: FieldValue.serverTimestamp() });
      return true;
    } catch (e) {
      // ALREADY_EXISTS: this family has had its reminder
      if ((e as { code?: number }).code === 6) return false;
      throw e;
    }
  },
  async release(familyId) {
    await getFirestore().doc(`reminders/${familyId}`).delete();
  },
  async emailOf(uid) {
    try {
      return (await getAuth().getUser(uid)).email ?? null;
    } catch {
      return null;
    }
  },
};

/** Resend's send API; the idempotency key stops a retried request from sending twice */
const sendWithResend: Send = async (email, idempotencyKey) => {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${resendKey.value()}`,
      "content-type": "application/json",
      "idempotency-key": idempotencyKey,
    },
    body: JSON.stringify({ from: FROM, to: [email.to], reply_to: "support@drivetron.app", subject: email.subject, text: email.text, html: email.html }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
};

/**
 * Once a day: the one reminder email for logs with no drives 2 to 30 days after setup, to the
 * owner if they're a supervising adult. Logic in reminder.ts.
 */
export const sendDriveReminders = onSchedule(
  { schedule: "every day 10:00", timeZone: "America/Denver", region: "us-central1", secrets: [resendKey], memory: "256MiB", timeoutSeconds: 120, retryCount: 0 },
  async () => {
    await sendReminders(Date.now(), reminderStore, sendWithResend, logger, reminderTestTo.value() || undefined);
  }
);
