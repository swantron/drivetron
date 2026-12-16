import { describe, expect, it } from "vitest";
import { compose, DRIVE_BY_DRIVE_STATES, REMIND_AFTER, sendReminders, type Email, type ReminderFamily, type ReminderStore } from "../../../functions/src/reminder";
import { STATES } from "@/states";

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

const family = (over: Partial<ReminderFamily> = {}): ReminderFamily => ({
  id: "f1",
  createdAt: NOW - 3 * DAY,
  ownerUid: "mom",
  members: { mom: { name: "Dana Smith", role: "supervisor" } },
  learners: { primary: { name: "Emma Smith" } },
  ...over,
});

function setup(families: ReminderFamily[], opts: { drives?: string[]; claimed?: string[]; emails?: Record<string, string>; failSend?: boolean } = {}) {
  const claimed = new Set(opts.claimed ?? []);
  const sent: { email: Email; key: string }[] = [];
  const errors: string[] = [];
  const store: ReminderStore = {
    familiesCreatedSince: async (since) => families.filter((f) => (f.createdAt ?? 0) >= since),
    hasDrives: async (id) => (opts.drives ?? []).includes(id),
    claim: async (id) => (claimed.has(id) ? false : (claimed.add(id), true)),
    release: async (id) => void claimed.delete(id),
    emailOf: async (uid) => (opts.emails ?? { mom: "dana@example.com" })[uid] ?? null,
  };
  const send = async (email: Email, key: string) => {
    if (opts.failSend) throw new Error("boom");
    sent.push({ email, key });
  };
  const log = { info: () => {}, warn: () => {}, error: (m: string) => void errors.push(m) };
  return { store, send, log, sent, claimed, errors };
}

describe("sendReminders", () => {
  it("emails the owner of a log with no drives, once", async () => {
    const t = setup([family()]);
    expect(await sendReminders(NOW, t.store, t.send, t.log)).toEqual({ sent: 1, skipped: 0, failed: 0 });
    expect(t.sent[0].email.to).toBe("dana@example.com");
    expect(t.sent[0].key).toBe("reminder-f1");
    // The next day's run finds the claim and sends nothing
    expect((await sendReminders(NOW + DAY, t.store, t.send, t.log)).sent).toBe(0);
    expect(t.sent).toHaveLength(1);
  });

  it("waits two days after setup, and gives up after thirty", async () => {
    const t = setup([family({ id: "new", createdAt: NOW - REMIND_AFTER + 1000 }), family({ id: "old", createdAt: NOW - 31 * DAY })]);
    expect((await sendReminders(NOW, t.store, t.send, t.log)).sent).toBe(0);
  });

  it("skips logs with drives, the Play review family, owners without an email, and teen owners", async () => {
    const t = setup(
      [
        family({ id: "drove" }),
        family({ id: "playReview" }),
        family({ id: "noEmail", ownerUid: "dad", members: { dad: { name: "Sam", role: "supervisor" } } }),
        family({ id: "teen", ownerUid: "kid", members: { kid: { name: "Emma", role: "learner" } } }),
      ],
      { drives: ["drove"], emails: { mom: "dana@example.com", kid: "emma@example.com" } }
    );
    expect(await sendReminders(NOW, t.store, t.send, t.log)).toEqual({ sent: 0, skipped: 4, failed: 0 });
  });

  it("drops the claim when the send fails, so tomorrow retries, and logs an error", async () => {
    const t = setup([family()], { failSend: true });
    expect((await sendReminders(NOW, t.store, t.send, t.log)).failed).toBe(1);
    expect(t.claimed.has("f1")).toBe(false);
    expect(t.errors).toEqual(["reminder email failed"]);
  });

  it("in test mode sends to the test address and records nothing", async () => {
    const t = setup([family()]);
    await sendReminders(NOW, t.store, t.send, t.log, "joe@example.com");
    expect(t.sent[0].email.to).toBe("joe@example.com");
    expect(t.claimed.size).toBe(0);
  });
});

describe("compose", () => {
  it("names the parent and the teen, and offers the invite while the parent is alone", () => {
    const e = compose(family(), "dana@example.com");
    expect(e.subject).toBe("Logging Emma's first drive");
    expect(e.text).toMatch(/^Hi Dana,/);
    expect(e.text).toContain("Next time Emma drives");
    expect(e.text).toContain("Three ways");
    expect(e.text).toContain("Invite Emma");
    expect(e.html).toContain('<a href="https://drivetron.app/home">');
  });

  it("leaves out the invite once others have joined, and copes with no learner name", () => {
    const e = compose(family({ learners: {}, members: { mom: { name: "Dana", role: "supervisor" }, dad: { name: "Sam", role: "supervisor" } } }), "x");
    expect(e.subject).toBe("Logging your teen's first drive");
    expect(e.text).toContain("Two ways");
    expect(e.text).not.toContain("Invite");
    expect(e.text).toContain("Next time your teen drives");
  });

  it("sends paper hours to the earlier-hours fields, or to past drives where a daily or weekly limit applies", () => {
    expect(compose(family(), "x").text).toContain("https://drivetron.app/family#earlier-hours");
    expect(compose(family(), "x").html).toContain('<a href="https://drivetron.app/family#earlier-hours">');
    const tx = compose(family({ state: "TX" }), "x").text;
    expect(tx).toContain("https://drivetron.app/drives/edit");
    expect(tx).not.toContain("earlier-hours");
  });

  it("doesn't ask for earlier hours a family already entered, or call the log empty", () => {
    const e = compose(family({ learners: { primary: { name: "Emma Smith", prior: { totalMinutes: 2400 } } } }), "x");
    expect(e.text).not.toContain("earlier-hours");
    expect(e.text).not.toContain("aren't any drives");
    expect(e.text).toContain("with the hours driven so far");
    expect(e.text).toContain("Two ways to keep it going:");
    // With others already invited, only the timer step is left
    const joined = compose(
      family({
        learners: { primary: { name: "Emma Smith", prior: { totalMinutes: 2400 } } },
        members: { mom: { name: "Dana", role: "supervisor" }, dad: { name: "Sam", role: "supervisor" } },
      }),
      "x"
    );
    expect(joined.text).toContain("To keep it going:");
    expect(joined.text).toContain("1. Next time Emma drives");
    expect(joined.text).not.toContain("2.");
  });

  it("knows the same drive-by-drive states as the app", () => {
    expect([...DRIVE_BY_DRIVE_STATES].sort()).toEqual(STATES.filter((s) => s.countLimit).map((s) => s.code).sort());
  });

  it("escapes names in the HTML", () => {
    expect(compose(family({ learners: { primary: { name: "<b>Em</b>" } } }), "x").html).not.toContain("<b>Em");
  });
});
