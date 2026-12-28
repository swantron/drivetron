import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocsFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
  writeBatch,
  setDoc,
  arrayUnion,
  arrayRemove,
  deleteField,
  serverTimestamp,
  type Unsubscribe,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import { getFirebaseDb } from "./config";
import type { Drive, DriveInput, Family, Learner, Instructor, Member, SignOff, Vehicle } from "@/types";
import { PRIMARY_LEARNER } from "@/utils/learners";

const familiesCol = () => collection(getFirebaseDb(), "families");
const drivesCol = (familyId: string) => collection(getFirebaseDb(), "families", familyId, "drives");

/** No 0/O/1/I/L so it reads cleanly when said aloud or texted. */
export function makeInviteCode(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export function subscribeToMyFamily(
  uid: string,
  onData: (family: Family | null) => void,
  onError: (e: Error) => void
): Unsubscribe {
  const q = query(familiesCol(), where("memberUids", "array-contains", uid), limit(1));
  return onSnapshot(
    q,
    // Metadata changes too, so "no log" still arrives once the server confirms an empty cached result
    { includeMetadataChanges: true },
    (snap) => {
      // After 10 seconds without an answer, Firestore reports an empty cache as no results. On a phone
      // new to the log that isn't "no log": acting on it sent members to setup, to start a second one.
      if (snap.empty && snap.metadata.fromCache) return;
      const d = snap.docs[0];
      onData(d ? ({ id: d.id, ...d.data() } as Family) : null);
    },
    onError
  );
}

export async function createFamily(
  user: User,
  input: { learner: Learner; me: Member; state: string }
): Promise<string> {
  const db = getFirebaseDb();
  const familyRef = doc(familiesCol());
  const inviteCode = makeInviteCode();
  const family: Omit<Family, "id"> = {
    learners: { [PRIMARY_LEARNER]: input.learner },
    ownerUid: user.uid,
    memberUids: [user.uid],
    members: { [user.uid]: input.me },
    inviteCode,
    state: input.state,
    createdAt: Date.now(),
  };
  const batch = writeBatch(db);
  batch.set(familyRef, family);
  batch.set(doc(db, "invites", inviteCode), { familyId: familyRef.id });
  await batch.commit();
  return familyRef.id;
}

export class InviteNotFoundError extends Error {}

export interface JoinRequest {
  uid: string;
  name: string;
  initials: string;
  role: Member["role"];
  code: string;
  createdAt: number;
  /** The requester's sign-in address (Google or email link), verified by the rules. Missing on old requests. */
  email?: string | null;
}

const PENDING_KEY = "drivetron.pendingFamilyId";

/** The family this device asked to join, so the waiting screen survives a reload. */
export function pendingFamilyId(): string | null {
  try {
    return localStorage.getItem(PENDING_KEY);
  } catch {
    return null;
  }
}

function setPendingFamilyId(id: string | null) {
  try {
    if (id) localStorage.setItem(PENDING_KEY, id);
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    // Private mode: they'd re-enter the code after a reload, which just refreshes the request
  }
}

/**
 * Asks to join the family behind an invite code. The owner approves and confirms the role;
 * until then the requester can see only their own request.
 */
export async function requestToJoin(user: User, code: string, me: Member): Promise<string> {
  const db = getFirebaseDb();
  const normalized = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  const invite = await getDoc(doc(db, "invites", normalized));
  if (!invite.exists()) throw new InviteNotFoundError("No family uses that code");
  const familyId = invite.data().familyId as string;
  await setDoc(doc(db, "families", familyId, "joinRequests", user.uid), {
    name: me.name,
    initials: me.initials,
    role: me.role,
    code: normalized,
    createdAt: Date.now(),
    // Only a verified address (the rules check): the Play review account's isn't
    email: user.emailVerified ? (user.email ?? null) : null,
  });
  setPendingFamilyId(familyId);
  return familyId;
}

/** The requester's view of their own request: null once it's approved, declined or withdrawn. */
export function subscribeToMyJoinRequest(
  familyId: string,
  uid: string,
  onData: (exists: boolean) => void
): Unsubscribe {
  return onSnapshot(
    doc(getFirebaseDb(), "families", familyId, "joinRequests", uid),
    (snap) => {
      if (!snap.exists()) setPendingFamilyId(null);
      onData(snap.exists());
    },
    () => onData(false)
  );
}

export async function withdrawJoinRequest(familyId: string, uid: string) {
  await deleteDoc(doc(getFirebaseDb(), "families", familyId, "joinRequests", uid));
  setPendingFamilyId(null);
}

/**
 * Retries on error: right after a family is created or ownership changes, the server can briefly
 * reject the listener before it sees the new membership (same race the drives listener handles).
 */
export function subscribeToJoinRequests(familyId: string, onData: (reqs: JoinRequest[]) => void): Unsubscribe {
  let unsub: Unsubscribe = () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let attempt = 0;
  const listen = () => {
    unsub = onSnapshot(
      collection(getFirebaseDb(), "families", familyId, "joinRequests"),
      (snap) => {
        attempt = 0;
        onData(snap.docs.map((d) => ({ uid: d.id, ...d.data() }) as JoinRequest));
      },
      () => {
        onData([]);
        if (stopped || attempt >= 5) return;
        attempt += 1;
        timer = setTimeout(listen, 2000 * attempt);
      }
    );
  };
  listen();
  return () => {
    stopped = true;
    clearTimeout(timer);
    unsub();
  };
}

/** Owner only: adds the requester with the role the owner chose, and clears the request. */
export async function approveJoinRequest(familyId: string, req: JoinRequest, role: Member["role"]) {
  const db = getFirebaseDb();
  const batch = writeBatch(db);
  batch.update(doc(db, "families", familyId), {
    memberUids: arrayUnion(req.uid),
    [`members.${req.uid}`]: { name: req.name, initials: req.initials, role },
    approvedUid: req.uid,
  });
  batch.delete(doc(db, "families", familyId, "joinRequests", req.uid));
  await batch.commit();
}

export async function declineJoinRequest(familyId: string, uid: string) {
  await deleteDoc(doc(getFirebaseDb(), "families", familyId, "joinRequests", uid));
}

/** A non-owner leaving. Drives they logged stay in the family's log. */
export async function leaveFamily(familyId: string, uid: string) {
  await updateDoc(doc(getFirebaseDb(), "families", familyId), {
    memberUids: arrayRemove(uid),
    [`members.${uid}`]: deleteField(),
  });
}

/** Accepts dotted paths ("members.uid", "learners.id") as well as top-level fields. */
export async function updateFamily(familyId: string, patch: Record<string, unknown>) {
  await updateDoc(doc(getFirebaseDb(), "families", familyId), patch);
}

/**
 * Moves a pre-multi-learner family's top-level learner fields into learners["primary"].
 * Idempotent: drives without a learnerId already count as the primary learner's.
 */
export function migrateLegacyLearner(family: Family) {
  if (family.learners && Object.keys(family.learners).length > 0) return;
  if (!family.learnerName) return;
  fireAndForget(
    updateFamily(family.id, {
      [`learners.${PRIMARY_LEARNER}`]: {
        name: family.learnerName,
        dob: family.learnerDob ?? "",
        permitDate: family.permitDate ?? "",
      },
      // The legacy fields stay: an installed copy still on the old version reads them until it updates.
    })
  );
}

export function saveLearner(familyId: string, id: string, learner: Learner, onError?: (e: Error) => void) {
  fireAndForget(updateFamily(familyId, { [`learners.${id}`]: learner }), onError);
}

export function removeLearner(familyId: string, id: string, onError?: (e: Error) => void) {
  fireAndForget(updateFamily(familyId, { [`learners.${id}`]: deleteField() }), onError);
}

export function saveVehicle(familyId: string, id: string, vehicle: Vehicle, onError?: (e: Error) => void) {
  fireAndForget(updateFamily(familyId, { [`vehicles.${id}`]: vehicle }), onError);
}

export function saveInstructor(familyId: string, id: string, instructor: Instructor, onError?: (e: Error) => void) {
  fireAndForget(updateFamily(familyId, { [`instructors.${id}`]: instructor }), onError);
}

export function removeInstructor(familyId: string, id: string, onError?: (e: Error) => void) {
  fireAndForget(updateFamily(familyId, { [`instructors.${id}`]: deleteField() }), onError);
}

/**
 * Renames a vehicle in the garage and on the drives that used it (they keep a copy of the name for
 * the printed log). The name isn't part of a sign-off, so confirmed drives stay confirmed.
 */
export function renameVehicle(familyId: string, id: string, name: string, driveIds: string[], onError?: (e: Error) => void) {
  const db = getFirebaseDb();
  const now = Date.now();
  // A batch holds 500 writes; the first also carries the garage entry
  for (let i = 0; i === 0 || i < driveIds.length; i += 450) {
    const batch = writeBatch(db);
    if (i === 0) batch.update(doc(db, "families", familyId), { [`vehicles.${id}`]: { name } });
    for (const did of driveIds.slice(i, i + 450)) batch.update(doc(drivesCol(familyId), did), { vehicleName: name, updatedAt: now });
    fireAndForget(batch.commit(), onError);
  }
}

export function removeVehicle(familyId: string, id: string, onError?: (e: Error) => void) {
  fireAndForget(updateFamily(familyId, { [`vehicles.${id}`]: deleteField() }), onError);
}

/** Owner only: drops a member from the log. Their past drives stay. */
export async function removeMember(family: Family, uid: string) {
  await updateDoc(doc(getFirebaseDb(), "families", family.id), {
    memberUids: arrayRemove(uid),
    [`members.${uid}`]: deleteField(),
  });
}

/** Owner only: hands the log to another supervising adult. The old owner stays as a supervisor. */
export async function transferOwnership(familyId: string, toUid: string) {
  await updateDoc(doc(getFirebaseDb(), "families", familyId), { ownerUid: toUid });
}

/**
 * Owner only: permanently deletes the log — every drive, pending request, the invite code and the
 * family itself. Reads from the server (not the offline cache) so nothing is left behind, which
 * means it needs a connection. The family goes last: the rules check ownership against it.
 */
export async function deleteLog(family: Family) {
  const db = getFirebaseDb();
  const [drives, requests, unlocks] = await Promise.all([
    getDocsFromServer(drivesCol(family.id)),
    getDocsFromServer(collection(db, "families", family.id, "joinRequests")),
    getDocsFromServer(collection(db, "families", family.id, "unlocks")),
  ]);
  const refs = [...drives.docs, ...requests.docs, ...unlocks.docs].map((d) => d.ref);
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(db);
    refs.slice(i, i + 400).forEach((r) => batch.delete(r));
    await batch.commit();
  }
  const last = writeBatch(db);
  last.delete(doc(db, "invites", family.inviteCode));
  last.delete(doc(db, "families", family.id));
  await last.commit();
}

/** Owner only: invalidates the old code (e.g. after it was shared too widely). */
export async function rotateInviteCode(family: Family): Promise<string> {
  const db = getFirebaseDb();
  const code = makeInviteCode();
  const batch = writeBatch(db);
  batch.set(doc(db, "invites", code), { familyId: family.id });
  batch.update(doc(db, "families", family.id), { inviteCode: code });
  batch.delete(doc(db, "invites", family.inviteCode));
  await batch.commit();
  return code;
}

/** Ids of the learners whose unlock has been paid (written by the Stripe webhook function). */
export function subscribeToUnlocks(familyId: string, onData: (learnerIds: string[]) => void, onError: (e: Error) => void): Unsubscribe {
  return onSnapshot(collection(getFirebaseDb(), "families", familyId, "unlocks"), (snap) => onData(snap.docs.map((d) => d.id)), onError);
}

/**
 * Drives, plus the ids of those saved on this phone but not yet on the server (the other phones
 * can't see them until they are). Metadata changes are included so a drive's id leaves that set
 * the moment the server acknowledges it, even when its data didn't change.
 */
export function subscribeToDrives(
  familyId: string,
  onData: (drives: Drive[], pendingIds: Set<string>) => void,
  onError: (e: Error) => void
): Unsubscribe {
  const q = query(drivesCol(familyId), orderBy("startedAt", "desc"));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) =>
      onData(
        snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Drive),
        new Set(snap.docs.filter((d) => d.metadata.hasPendingWrites).map((d) => d.id))
      ),
    onError
  );
}

// Writes don't await the server: with the offline cache they resolve once the server acks,
// which never happens in a dead zone. Fire them and let the snapshot listener reflect the change.
function fireAndForget(p: Promise<unknown>, onError?: (e: Error) => void) {
  p.catch((e) => {
    console.error(e);
    onError?.(e);
  });
}

export function addDrive(familyId: string, drive: DriveInput, onError?: (e: Error) => void): string {
  const ref = doc(drivesCol(familyId));
  // syncedAt is stamped by the server when the write arrives. The log compares it with startedAt
  // to flag a "live" drive that reached the server long after it claims to have started.
  fireAndForget(setDoc(ref, { ...drive, syncedAt: serverTimestamp() }), onError);
  return ref.id;
}

/** Updates rather than replaces, so the server-set syncedAt is never touched. */
export function saveDrive(familyId: string, id: string, drive: DriveInput, onError?: (e: Error) => void) {
  fireAndForget(updateDoc(doc(drivesCol(familyId), id), { ...drive }), onError);
}

export function patchDrive(familyId: string, id: string, patch: Partial<DriveInput>, onError?: (e: Error) => void) {
  fireAndForget(updateDoc(doc(drivesCol(familyId), id), { ...patch, updatedAt: Date.now() }), onError);
}

/**
 * A supervising adult confirming finished drives (a teen's own timers, usually). One batch, so
 * "Confirm all" lands together; fire-and-forget like other drive writes.
 */
export function confirmDrives(familyId: string, signOffs: { id: string; signOff: SignOff }[], onError?: (e: Error) => void) {
  const db = getFirebaseDb();
  const batch = writeBatch(db);
  for (const { id, signOff } of signOffs) batch.update(doc(drivesCol(familyId), id), { signedOff: signOff, updatedAt: signOff.at });
  fireAndForget(batch.commit(), onError);
}

export function removeDrive(familyId: string, id: string, onError?: (e: Error) => void) {
  fireAndForget(deleteDoc(doc(drivesCol(familyId), id)), onError);
}
