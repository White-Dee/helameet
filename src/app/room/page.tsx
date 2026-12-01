"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { MeetingRoomExperience } from "@/components/room/MeetingRoomExperience";

function RoomQueryContent() {
  const searchParams = useSearchParams();
  const rawCode = searchParams.get("code") || "hela-design-sync";
  const cleaned =
    rawCode
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "hela-design-sync";

  return <MeetingRoomExperience roomCode={cleaned} />;
}

export default function RoomPageByQuery() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#090D14] text-slate-300">
          <Loader2 className="mr-2.5 h-5 w-5 animate-spin text-emerald-400" />
          <span className="text-sm font-medium">Opening HelaMeet room...</span>
        </div>
      }
    >
      <RoomQueryContent />
    </Suspense>
  );
}
