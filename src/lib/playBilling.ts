"use client";

/**
 * Google Play Billing in the Play app (a Trusted Web Activity; android/ registers the Digital Goods
 * handler and Play's payment app). Play's payments policy requires it there for the unlock, and
 * Stripe stays on the website and iPhone. The price comes from Play (localized, and whatever is set
 * in Play Console), never from PRICE_LABEL.
 *
 * Buying: PaymentRequest with Play's method opens Play's sheet; its purchase token goes to the
 * verifyPlayPurchase function (functions/src/play.ts), which checks it with Google, writes the
 * learner's unlock and consumes the purchase. A purchase Play still lists as unconsumed was paid but
 * never confirmed here (app closed, network gone); `finishPendingPlayPurchases` retries those.
 *
 * Not available in the WebView fallback (no Chrome) or in a browser: there these return null/false.
 */

import { getFirebaseFunctions } from "@/lib/firebase/config";
import { clearPendingUnlock, readPendingUnlock, rememberPendingUnlock } from "@/lib/pendingUnlock";
import { nowMs } from "@/utils/time";

export const PLAY_BILLING = "https://play.google.com/billing";
/** Matches PLAY_PRODUCT_ID in functions/src/play.ts and the in-app product in Play Console */
export const PLAY_PRODUCT_ID = "learner_unlock";

interface ItemDetails {
  itemId: string;
  price: { currency: string; value: string };
}
interface PurchaseDetails {
  itemId: string;
  purchaseToken: string;
}
interface DigitalGoodsService {
  getDetails(itemIds: string[]): Promise<ItemDetails[]>;
  listPurchases(): Promise<PurchaseDetails[]>;
}
declare global {
  interface Window {
    getDigitalGoodsService?: (serviceProvider: string) => Promise<DigitalGoodsService>;
  }
}

let service: Promise<DigitalGoodsService | null> | null = null;

/**
 * Why Play Billing isn't available, shown in small print on the "can't be bought here" card so a
 * failure on a real phone can be told apart without a debugger: no-api (the page has no Digital
 * Goods API: not the Play app's Chrome, or the payment permission is blocked), service (Chrome
 * refused the service, with its message), no-product (Play returned no learner_unlock), details.
 */
let diagnostic: string | null = null;
export function playDiagnostic(): string | null {
  return diagnostic;
}
const errText = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 120);

/** Play's Digital Goods service, or null outside the Play app (or when Play Billing isn't there). */
export function playService(): Promise<DigitalGoodsService | null> {
  if (!service) {
    if (typeof window === "undefined" || !window.getDigitalGoodsService) {
      diagnostic = "no-api";
      service = Promise.resolve(null);
    } else {
      service = window.getDigitalGoodsService(PLAY_BILLING).catch((e: unknown) => {
        diagnostic = `service ${errText(e)}`;
        return null;
      });
    }
  }
  return service;
}

/** The unlock's price as Play shows it ("$9.99"), or null when it can't be bought here. */
export async function playPrice(): Promise<string | null> {
  const s = await playService();
  if (!s) return null;
  try {
    const [item] = await s.getDetails([PLAY_PRODUCT_ID]);
    if (!item) {
      diagnostic = "no-product";
      return null;
    }
    return new Intl.NumberFormat(undefined, { style: "currency", currency: item.price.currency }).format(
      Number(item.price.value)
    );
  } catch (e) {
    diagnostic = `details ${errText(e)}`;
    return null;
  }
}

export type PlayOutcome = "unlocked" | "pending" | "canceled" | "failed";

/** `learnerId` null: only finish (consume) a purchase this family already recorded (`retryOnly`) */
async function verify(purchaseToken: string, familyId: string, learnerId: string | null): Promise<string> {
  const { httpsCallable } = await import("firebase/functions");
  const call = httpsCallable<
    { purchaseToken: string; familyId: string; learnerId?: string; retryOnly?: boolean },
    { result: string }
  >(await getFirebaseFunctions(), "verifyPlayPurchase");
  const data = learnerId === null ? { purchaseToken, familyId, retryOnly: true } : { purchaseToken, familyId, learnerId };
  return (await call(data)).data.result;
}

/** Opens Play's purchase sheet for this learner's unlock and confirms the purchase with the server. */
export async function buyWithPlay(familyId: string, learnerId: string): Promise<PlayOutcome> {
  // The total is required by PaymentRequest but ignored: Play charges the product's own price.
  const request = new PaymentRequest([{ supportedMethods: PLAY_BILLING, data: { sku: PLAY_PRODUCT_ID } }], {
    total: { label: "Total", amount: { currency: "USD", value: "0" } },
  });
  let response: PaymentResponse;
  try {
    rememberPendingUnlock(familyId, learnerId, nowMs());
    response = await request.show();
  } catch {
    clearPendingUnlock();
    return "canceled";
  }
  const { purchaseToken } = response.details as { purchaseToken?: string };
  if (!purchaseToken) {
    await response.complete("fail");
    return "failed";
  }
  try {
    const result = await verify(purchaseToken, familyId, learnerId);
    await response.complete(result === "unlocked" || result === "pending" ? "success" : "fail");
    if (result === "unlocked") clearPendingUnlock();
    return result === "unlocked" || result === "pending" ? result : "failed";
  } catch {
    // Paid, but not confirmed yet: Play keeps listing it until it's consumed, so it's retried later
    await response.complete("success");
    return "pending";
  }
}

/**
 * Retries purchases that were paid but never confirmed (Play lists them until they're consumed),
 * for the learner this device remembers buying for. Returns true when one unlocked.
 */
export async function finishPendingPlayPurchases(familyId: string): Promise<boolean> {
  const s = await playService();
  if (!s) return false;
  // The learner a purchase in progress was for, if it's this family's. Without one, only purchases
  // the server already recorded get finished: Play refunds any it isn't told were consumed in 3 days.
  const pending = readPendingUnlock(nowMs());
  const learnerId = pending?.familyId === familyId ? pending.learnerId : null;
  let unlocked = false;
  try {
    for (const p of await s.listPurchases()) {
      if (p.itemId !== PLAY_PRODUCT_ID) continue;
      if ((await verify(p.purchaseToken, familyId, learnerId)) === "unlocked") unlocked = true;
    }
  } catch {
    return unlocked;
  }
  if (unlocked && learnerId) clearPendingUnlock();
  return unlocked;
}
