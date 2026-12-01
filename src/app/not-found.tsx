"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Video } from "lucide-react";
import { getRoomRouteHref } from "@/lib/client-identity";

export default function NotFoundPage() {
  const router = useRouter();

  useEffect(() => {
    if (typeof window === "undefined") return;
    const path = window.location.pathname || "";
    const roomMatch = path.match(/\/room\/([^/?#]+)/);
    if (roomMatch && roomMatch[1]) {
      router.replace(getRoomRouteHref(roomMatch[1]));
    }
  }, [router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#090D14] p-6 text-center text-slate-100">
      <div className="max-w-md space-y-4 rounded-2xl border border-slate-800 bg-[#101622] p-8 shadow-2xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
          <Video className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-50">Page Not Found</h1>
        <p className="text-xs leading-relaxed text-slate-400">
          This link could not be found, or the meeting room URL may have moved.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Go to HelaMeet Workspace</span>
        </Link>
      </div>
    </div>
  );
}
