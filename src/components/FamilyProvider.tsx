"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { migrateLegacyLearner, subscribeToDrives, subscribeToMyFamily, subscribeToUnlocks } from "@/lib/firebase/firestore";
import { freeMinutesLeft } from "@/lib/pricing";
import { driveLearnerId, learnersOf, vehiclesOf, type LearnerWithId, type VehicleWithId } from "@/utils/learners";
import type { Drive, Family, Member } from "@/types";
import { getState, type StateRules } from "@/states";

interface FamilyContextValue {
  /** false until we know whether this user belongs to a family */
  loaded: boolean;
  family: Family | null;
  learners: LearnerWithId[];
  /** The learner this device is looking at (remembered per device) */
  learner: LearnerWithId | null;
  setLearnerId: (id: string) => void;
  vehicles: VehicleWithId[];
  /** The selected learner's drives, newest first */
  drives: Drive[];
  /** Every learner's drives */
  allDrives: Drive[];
  drivesLoaded: boolean;
  /** The selected learner's in-progress drive, if a timer is running on any device */
  activeDrive: Drive | null;
  error: string | null;
  /** This user's entry in the family */
  me: Member | null;
  /** Supervisors can add past drives, edit any drive, and edit learner details */
  isSupervisor: boolean;
  isOwner: boolean;
  /** The state rules this log follows (Montana for logs created before multi-state support) */
  rules: StateRules;
  /** The selected learner has used the free hours and needs the paid unlock to log more */
  locked: boolean;
  /** Free minutes the selected learner has left, or null when the paywall doesn't apply to them */
  freeLeft: number | null;
  /** Learner ids with a paid unlock (null until loaded) */
  unlocks: ReadonlySet<string> | null;
  /** Drives saved on this phone that haven't reached the server (or the other phones) yet */
  pendingIds: ReadonlySet<string>;
}

const LEARNER_KEY = "drivetron.learnerId";

function storedLearnerId(): string | null {
  try {
    return localStorage.getItem(LEARNER_KEY);
  } catch {
    return null;
  }
}

const NONE: ReadonlySet<string> = new Set();

const FamilyContext = createContext<FamilyContextValue | undefined>(undefined);

export function FamilyProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  // Each piece of state remembers which key it was loaded for, so switching accounts
  // never briefly shows the previous user's data.
  const [famState, setFamState] = useState<{ uid: string; family: Family | null; error: string | null } | null>(null);
  const [driveState, setDriveState] = useState<{ familyId: string; drives: Drive[]; pendingIds: Set<string> } | null>(null);

  // Right after switching accounts the first family query can be refused (permission-denied) while
  // the database connection is still on the previous sign-in. A listener that errors is dead, so try
  // again a few times before showing the error.
  const [famRetry, setFamRetry] = useState<{ uid: string; n: number }>({ uid: "", n: 0 });
  const famTries = famRetry.uid === uid ? famRetry.n : 0;
  useEffect(() => {
    if (!uid) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = subscribeToMyFamily(
      uid,
      (family) => setFamState({ uid, family, error: null }),
      (e) => {
        if (famTries < 3) {
          console.warn("family subscription failed, retrying", e.message);
          timer = setTimeout(() => setFamRetry({ uid, n: famTries + 1 }), 1500 * (famTries + 1));
        } else {
          setFamState({ uid, family: null, error: e.message });
        }
      }
    );
    return () => {
      unsub();
      if (timer) clearTimeout(timer);
    };
  }, [uid, famTries]);

  const fam = famState && famState.uid === uid ? famState : null;
  const familyId = fam?.family?.id ?? null;

  // A listener that errors is dead for good. That happens right after creating or joining a family:
  // the family snapshot arrives from the local cache before the server has it, so the drives rules
  // can't see the membership yet. Resubscribe after a pause instead of silently showing nothing.
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!familyId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = subscribeToDrives(
      familyId,
      (drives, pendingIds) => setDriveState({ familyId, drives, pendingIds }),
      (e) => {
        console.warn("drives subscription failed, retrying", e.message);
        timer = setTimeout(() => setRetry((n) => n + 1), 2000);
      }
    );
    return () => {
      unsub();
      if (timer) clearTimeout(timer);
    };
  }, [familyId, retry]);

  const allDrives = driveState && driveState.familyId === familyId ? driveState.drives : [];

  // Paid unlocks. Until they load, nobody is treated as locked (a family that paid never sees the gate flash).
  const [unlockState, setUnlockState] = useState<{ familyId: string; ids: Set<string> } | null>(null);
  useEffect(() => {
    if (!familyId) return;
    return subscribeToUnlocks(
      familyId,
      (ids) => setUnlockState({ familyId, ids: new Set(ids) }),
      (e) => console.warn("unlocks subscription failed", e.message)
    );
  }, [familyId, retry]);
  const unlocks = unlockState && unlockState.familyId === familyId ? unlockState.ids : null;
  const family = fam?.family ?? null;

  // Families from before multi-learner support get their learner moved into the learners map.
  const needsMigration =
    !!family && !family.learners && !!family.learnerName && !!uid && family.members[uid]?.role === "supervisor";
  useEffect(() => {
    if (needsMigration && family) migrateLegacyLearner(family);
  }, [needsMigration, family]);

  const [pickedLearnerId, setPickedLearnerId] = useState<string | null>(() =>
    typeof window === "undefined" ? null : storedLearnerId()
  );
  const setLearnerId = (id: string) => {
    setPickedLearnerId(id);
    try {
      localStorage.setItem(LEARNER_KEY, id);
    } catch {
      // Private mode: the pick lasts until the app closes
    }
  };

  const learners = family ? learnersOf(family) : [];
  const learner = learners.find((l) => l.id === pickedLearnerId) ?? learners[0] ?? null;
  const drives = learner ? allDrives.filter((d) => driveLearnerId(d) === learner.id) : [];
  const loggedMinutes = drives.reduce((s, d) => s + (d.endedAt !== null ? d.dayMinutes + d.nightMinutes : 0), 0);
  const freeLeft = family && learner && unlocks ? freeMinutesLeft(family, learner.id, loggedMinutes, unlocks) : null;
  const locked = freeLeft === 0;

  const value: FamilyContextValue = {
    loaded: fam !== null,
    family,
    learners,
    learner,
    setLearnerId,
    vehicles: family ? vehiclesOf(family) : [],
    drives,
    allDrives,
    drivesLoaded: driveState !== null && driveState.familyId === familyId,
    activeDrive: drives.find((d) => d.endedAt === null) ?? null,
    error: fam?.error ?? null,
    me: (uid && family?.members[uid]) || null,
    isSupervisor: !!uid && family?.members[uid]?.role === "supervisor",
    isOwner: !!uid && family?.ownerUid === uid,
    rules: getState(family?.state),
    locked,
    freeLeft,
    unlocks,
    pendingIds: driveState && driveState.familyId === familyId ? driveState.pendingIds : NONE,
  };

  return <FamilyContext.Provider value={value}>{children}</FamilyContext.Provider>;
}

export function useFamily() {
  const ctx = useContext(FamilyContext);
  if (!ctx) throw new Error("useFamily must be used within FamilyProvider");
  return ctx;
}
