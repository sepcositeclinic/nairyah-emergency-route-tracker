"use client";

import { useEffect } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export default function AuthCallbackPage() {
  useEffect(() => {
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
    const homeUrl = `${window.location.origin}${basePath}/`;

    const finishAuth = async () => {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        const params = new URLSearchParams(window.location.search);
        const code = params.get("code");
        if (code) {
          try {
            await supabase.auth.exchangeCodeForSession(code);
          } catch {
            // Fall through to home screen where auth state will resolve
          }
        }
      }
      window.location.replace(homeUrl);
    };

    finishAuth();
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6 text-sm">
      Signing you in to Nairyah-1 IPP Emergency Route Tracking...
    </div>
  );
}
