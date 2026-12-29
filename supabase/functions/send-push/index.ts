// Supabase Edge Function: send-push
// Sends Web Push notifications to subscribed staff devices even when the PWA is closed.
//
// Required Supabase Secrets:
//   supabase secrets set VAPID_PUBLIC_KEY="..." VAPID_PRIVATE_KEY="..." VAPID_SUBJECT="mailto:admin@nairyah1-ert.local"
//
// Deploy command:
//   supabase functions deploy send-push --no-verify-jwt

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface PushRequestBody {
  type: "emergency" | "road_closure" | "road_reopened";
  title: string;
  body: string;
  tag?: string;
  targetRoles?: string[];
  senderUserId?: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY") || "";
    const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY") || "";
    const vapidSubject =
      Deno.env.get("VAPID_SUBJECT") || "mailto:admin@nairyah1-ert.local";

    if (!vapidPublicKey || !vapidPrivateKey) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: "VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY secrets are not set.",
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const payload = (await req.json()) as PushRequestBody;
    const targetRoles =
      Array.isArray(payload.targetRoles) && payload.targetRoles.length > 0
        ? payload.targetRoles
        : payload.type === "emergency"
        ? ["medical", "admin"]
        : ["medical", "safety", "admin"];

    const { data: subs, error } = await supabase
      .from("push_subscriptions")
      .select("id, user_id, role, endpoint, p256dh, auth")
      .in("role", targetRoles);

    if (error) {
      throw error;
    }

    const recipients = (subs || []).filter((s) =>
      payload.type === "emergency"
        ? true
        : !payload.senderUserId || s.user_id !== payload.senderUserId
    );

    const notificationJson = JSON.stringify({
      type: payload.type,
      title: payload.title,
      body: payload.body,
      tag: payload.tag || `${payload.type}-${Date.now()}`,
    });

    const expiredIds: string[] = [];
    let sentCount = 0;

    await Promise.all(
      recipients.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            notificationJson,
            {
              TTL: payload.type === "emergency" ? 300 : 120,
              urgency: payload.type === "emergency" ? "high" : "normal",
            }
          );
          sentCount += 1;
        } catch (err: unknown) {
          const statusCode =
            typeof err === "object" && err !== null && "statusCode" in err
              ? Number((err as { statusCode?: number }).statusCode)
              : 0;
          if (statusCode === 404 || statusCode === 410) {
            expiredIds.push(sub.id);
          }
        }
      })
    );

    if (expiredIds.length > 0) {
      await supabase
        .from("push_subscriptions")
        .delete()
        .in("id", expiredIds);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        sent: sentCount,
        cleanedExpired: expiredIds.length,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : "Unknown push error",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
