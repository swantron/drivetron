import { describe, expect, it } from "vitest";
import {
  handlePlayPurchase,
  purchaseKey,
  type PlayApi,
  type PlayFamily,
  type PlayPaymentRecord,
  type PlayPurchase,
} from "../../../functions/src/play";

const TOKEN = "play-token-abcdefghijklmnop";
const config = { productId: "learner_unlock", priceCents: 999, currency: "USD" };
const FAMILY: PlayFamily = {
  exists: true,
  learners: { kid1: { name: "Maya" } },
  members: { parent: { role: "supervisor" }, teen: { role: "learner" } },
};
const PAID: PlayPurchase = { purchaseState: 0, consumptionState: 0, orderId: "GPA.1234", regionCode: "US", purchaseTimeMillis: "1800000000000" };

function setup(opts: { family?: PlayFamily; purchase?: PlayPurchase | null; earlier?: { familyId: string; learnerId: string }; consumeFails?: boolean } = {}) {
  const records: { key: string; payment: PlayPaymentRecord }[] = [];
  const consumed: string[] = [];
  const warnings: string[] = [];
  const store = {
    getFamily: async () => opts.family ?? FAMILY,
    getPurchase: async () => opts.earlier ?? null,
    record: async (key: string, payment: PlayPaymentRecord) => {
      records.push({ key, payment });
    },
  };
  const api: PlayApi = {
    get: async () => (opts.purchase === undefined ? PAID : opts.purchase),
    consume: async (_p, token) => {
      if (opts.consumeFails) throw new Error("503");
      consumed.push(token);
    },
  };
  const log = { info: () => {}, warn: (m: string) => warnings.push(m), error: () => {} };
  const run = (input: Partial<{ uid: string; purchaseToken: unknown; familyId: unknown; learnerId: unknown; retryOnly: unknown }> = {}) =>
    handlePlayPurchase({ uid: "parent", purchaseToken: TOKEN, familyId: "fam1", learnerId: "kid1", ...input }, config, store, api, log);
  return { run, records, consumed, warnings };
}

describe("handlePlayPurchase", () => {
  it("unlocks the learner, records the payment and consumes the purchase", async () => {
    const t = setup();
    expect(await t.run()).toBe("unlocked");
    expect(t.records).toHaveLength(1);
    expect(t.records[0].key).toBe(purchaseKey(TOKEN));
    expect(t.records[0].key).not.toContain(TOKEN);
    expect(t.records[0].payment).toMatchObject({
      source: "play",
      familyId: "fam1",
      learnerId: "kid1",
      uid: "parent",
      orderId: "GPA.1234",
      amount: 999,
      livemode: true,
      purchaseTimeMillis: 1800000000000,
    });
    expect(t.consumed).toEqual([TOKEN]);
  });

  it("marks a license tester's purchase as not live", async () => {
    const t = setup({ purchase: { ...PAID, purchaseType: 0 } });
    expect(await t.run()).toBe("unlocked");
    expect(t.records[0].payment.livemode).toBe(false);
  });

  it("only lets a supervising adult in the family use it, for a learner in it", async () => {
    expect(await setup().run({ uid: "teen" })).toBe("not-allowed");
    expect(await setup().run({ uid: "stranger" })).toBe("not-allowed");
    expect(await setup().run({ learnerId: "kid2" })).toBe("not-allowed");
    expect(await setup({ family: { exists: false } }).run()).toBe("not-allowed");
  });

  it("accepts a family's legacy primary learner", async () => {
    const t = setup({ family: { exists: true, learnerName: "Sam", members: { parent: { role: "supervisor" } } } });
    expect(await t.run({ learnerId: "primary" })).toBe("unlocked");
  });

  it("rejects malformed input before calling anything", async () => {
    const t = setup();
    expect(await t.run({ purchaseToken: 42 })).toBe("bad-request");
    expect(await t.run({ purchaseToken: "short" })).toBe("bad-request");
    expect(await t.run({ familyId: "../x" })).toBe("bad-request");
    expect(await t.run({ learnerId: "" })).toBe("bad-request");
    expect(t.records).toHaveLength(0);
  });

  it("doesn't unlock for unknown, canceled or pending purchases", async () => {
    expect(await setup({ purchase: null }).run()).toBe("invalid");
    expect(await setup({ purchase: { ...PAID, purchaseState: 1 } }).run()).toBe("invalid");
    const pending = setup({ purchase: { ...PAID, purchaseState: 2 } });
    expect(await pending.run()).toBe("pending");
    expect(pending.records).toHaveLength(0);
    expect(pending.consumed).toHaveLength(0);
  });

  it("won't unlock again with a purchase consumed somewhere else", async () => {
    const t = setup({ purchase: { ...PAID, consumptionState: 1 } });
    expect(await t.run()).toBe("used");
    expect(t.records).toHaveLength(0);
  });

  it("treats a retry for the same learner as done, and consumes again", async () => {
    const t = setup({ earlier: { familyId: "fam1", learnerId: "kid1" }, purchase: { ...PAID, consumptionState: 1 } });
    expect(await t.run()).toBe("unlocked");
    expect(t.records).toHaveLength(0);
    expect(t.consumed).toEqual([TOKEN]);
  });

  it("won't move a purchase to another learner", async () => {
    const t = setup({ earlier: { familyId: "fam1", learnerId: "kid0" } });
    expect(await t.run()).toBe("used");
  });

  it("on a retry, consumes a purchase this family recorded, for whichever learner", async () => {
    const t = setup({ earlier: { familyId: "fam1", learnerId: "kid0" } });
    expect(await t.run({ learnerId: undefined, retryOnly: true })).toBe("unlocked");
    expect(t.consumed).toEqual([TOKEN]);
    expect(t.records).toHaveLength(0);
  });

  it("on a retry, never records a new purchase or finishes another family's", async () => {
    const unknown = setup();
    expect(await unknown.run({ learnerId: undefined, retryOnly: true })).toBe("invalid");
    expect(unknown.records).toHaveLength(0);
    expect(unknown.consumed).toHaveLength(0);
    const other = setup({ earlier: { familyId: "fam2", learnerId: "kid1" } });
    expect(await other.run({ learnerId: undefined, retryOnly: true })).toBe("invalid");
    expect(other.consumed).toHaveLength(0);
    const teen = setup({ earlier: { familyId: "fam1", learnerId: "kid1" } });
    expect(await teen.run({ uid: "teen", learnerId: undefined, retryOnly: true })).toBe("not-allowed");
  });

  it("still unlocks when consuming fails, so the app can retry the consume", async () => {
    const t = setup({ consumeFails: true });
    expect(await t.run()).toBe("unlocked");
    expect(t.records).toHaveLength(1);
    expect(t.warnings).toContain("Couldn't consume Play purchase");
  });
});
