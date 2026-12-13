import { createHash } from "node:crypto";
import type { FamilySnapshot, Log } from "./webhook.js";

/**
 * Google Play Billing → unlock. The Play app (a Trusted Web Activity) buys the unlock through the
 * Digital Goods and Payment Request APIs, then hands the purchase token to the verifyPlayPurchase
 * callable function. This checks the token with the Play Developer API, writes the same
 * families/{fid}/unlocks/{learnerId} as the Stripe webhook, and consumes the purchase so the same
 * product can be bought again for another teen. Kept apart from Firebase so it's unit-tested from
 * the root (src/utils/__tests__/play.test.ts); index.ts adapts Firestore and the Play API.
 */

/** The in-app product: one-time, consumable (one purchase unlocks one learner). */
export const PLAY_PRODUCT_ID = "learner_unlock";
export const PLAY_PACKAGE = "app.drivetron";

/** The fields used from the Play Developer API's ProductPurchase */
export interface PlayPurchase {
  /** 0 purchased, 1 canceled, 2 pending (a cash payment, say, not made yet) */
  purchaseState?: number;
  /** 0 not consumed yet, 1 consumed */
  consumptionState?: number;
  orderId?: string;
  /** 0 test (a license tester's purchase, not charged), 1 promo, 2 rewarded; missing for a real purchase */
  purchaseType?: number;
  regionCode?: string;
  purchaseTimeMillis?: string;
}

export interface PlayApi {
  /** The purchase, or null when Play doesn't know the token */
  get(productId: string, token: string): Promise<PlayPurchase | null>;
  consume(productId: string, token: string): Promise<void>;
}

export interface PlayFamily extends FamilySnapshot {
  members?: Record<string, { role?: unknown }>;
}

export interface PlayPaymentRecord {
  source: "play";
  familyId: string;
  learnerId: string;
  /** Who bought it */
  uid: string;
  productId: string;
  orderId: string;
  /** The price in cents, from config: Play's purchase record doesn't carry it. Gross, before Google's fee. */
  amount: number;
  currency: string;
  /** False for a license tester's purchase, which Play doesn't charge */
  livemode: boolean;
  regionCode: string | null;
  purchaseTimeMillis: number | null;
  matched: true;
}

export interface PlayStore {
  getFamily(familyId: string): Promise<PlayFamily>;
  /** The learner an already recorded purchase unlocked, by the token's key */
  getPurchase(key: string): Promise<{ familyId: string; learnerId: string } | null>;
  /** Writes payments/{key} and families/{fid}/unlocks/{learnerId}, atomically */
  record(key: string, payment: PlayPaymentRecord): Promise<void>;
}

export type PlayResult =
  /** The learner is unlocked (now, or already by this same purchase) */
  | "unlocked"
  /** Paid for with a method that hasn't gone through yet; ask again later */
  | "pending"
  /** Not a purchase of the unlock Play knows about, or one that was canceled */
  | "invalid"
  /** Already used to unlock a different learner */
  | "used"
  /** The caller isn't a supervising adult in that family, or the learner isn't in it */
  | "not-allowed"
  | "bad-request";

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Payment records are keyed by a hash of the token: tokens are long, and this keeps them out of ids. */
export function purchaseKey(token: string): string {
  return `play-${createHash("sha256").update(token).digest("hex")}`;
}

export async function handlePlayPurchase(
  /**
   * `retryOnly`: the app found a purchase Play still lists as unconsumed. Consume it if it's one this
   * family already recorded, whichever learner it unlocked; never record a new one (no learner given).
   */
  input: { uid: string; purchaseToken: unknown; familyId: unknown; learnerId: unknown; retryOnly?: unknown },
  config: { productId: string; priceCents: number; currency: string },
  store: PlayStore,
  api: PlayApi,
  log: Log
): Promise<PlayResult> {
  const { uid, purchaseToken: token, familyId, learnerId } = input;
  if (typeof token !== "string" || token.length < 10 || token.length > 2000) return "bad-request";
  if (typeof familyId !== "string" || !ID.test(familyId)) return "bad-request";
  const key = purchaseKey(token);
  const consume = async () => {
    try {
      await api.consume(config.productId, token);
    } catch (e) {
      // The unlock is written; the app retries with any purchase Play still lists as unconsumed.
      // Play refunds a purchase that isn't consumed (or acknowledged) within 3 days.
      log.warn("Couldn't consume Play purchase", { key, error: String(e) });
    }
  };

  if (input.retryOnly === true) {
    const family = await store.getFamily(familyId);
    if (!family.exists || family.members?.[uid]?.role !== "supervisor") return "not-allowed";
    const earlier = await store.getPurchase(key);
    if (!earlier || earlier.familyId !== familyId) return "invalid";
    await consume();
    log.info("Retried an earlier Play purchase's consume", { key, familyId });
    return "unlocked";
  }

  if (typeof learnerId !== "string" || !ID.test(learnerId)) return "bad-request";
  const family = await store.getFamily(familyId);
  const learnerExists =
    learnerId in (family.learners ?? {}) || (learnerId === "primary" && !!family.learnerName);
  if (!family.exists || family.members?.[uid]?.role !== "supervisor" || !learnerExists) return "not-allowed";

  const earlier = await store.getPurchase(key);
  if (earlier) {
    if (earlier.familyId !== familyId || earlier.learnerId !== learnerId) return "used";
    // A retry after the unlock was written but the consume failed (or its reply was lost)
    await consume();
    return "unlocked";
  }

  const purchase = await api.get(config.productId, token);
  if (!purchase) {
    log.warn("Unknown Play purchase token", { key, familyId });
    return "invalid";
  }
  if (purchase.purchaseState === 2) return "pending";
  if (purchase.purchaseState !== 0) return "invalid";
  // Consumed with no record here: used somewhere this function never saw. Don't unlock again.
  if (purchase.consumptionState === 1) {
    log.warn("Play purchase already consumed", { key, familyId });
    return "used";
  }

  const time = Number(purchase.purchaseTimeMillis);
  await store.record(key, {
    source: "play",
    familyId,
    learnerId,
    uid,
    productId: config.productId,
    orderId: purchase.orderId ?? "",
    amount: config.priceCents,
    currency: config.currency,
    livemode: purchase.purchaseType !== 0,
    regionCode: purchase.regionCode ?? null,
    purchaseTimeMillis: Number.isFinite(time) ? time : null,
    matched: true,
  });
  log.info("Play purchase unlocked a learner", { key, familyId, learnerId, test: purchase.purchaseType === 0 });
  await consume();
  return "unlocked";
}
