"use client";

import { useToast } from "@/components/ui/Toast";
import { firstName, learnersOf } from "@/utils/learners";
import type { Family } from "@/types";

/** The family's invite as a share-sheet message (or copied, where there's no share sheet). */
export function useShareInvite(family: Family) {
  const { showToast } = useToast();
  return async () => {
    const link = `${window.location.origin}/setup?code=${family.inviteCode}`;
    const names = learnersOf(family).map((l) => firstName(l.name)).join(" & ");
    const text = `Join ${names ? `${names}'s` : "our"} driving log on Drivetron. Code: ${family.inviteCode}`;
    try {
      if (navigator.share) await navigator.share({ title: "Drivetron", text, url: link });
      else {
        await navigator.clipboard.writeText(`${text}\n${link}`);
        showToast("Invite copied", "success");
      }
    } catch {
      // Share sheet dismissed
    }
  };
}

export function InviteCode({ code }: { code: string }) {
  return <p className="rounded-lg bg-gray-100 py-3 text-center font-mono text-2xl tracking-[0.3em] dark:bg-gray-950">{code}</p>;
}
