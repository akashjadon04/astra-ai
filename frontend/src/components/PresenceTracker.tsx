"use client";

import { useEffect, useRef } from "react";
import { supabase } from "../lib/supabase";
import { useChatStore } from "../store/useChatStore";

export function PresenceTracker() {
  const { user } = useChatStore();
  const email = user?.email;
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!email) return;

    // Function to send a heartbeat
    const sendHeartbeat = async () => {
      // Only send if the document is visible
      if (document.visibilityState === "visible") {
        try {
          await supabase
            .from("zyrova_presence")
            .upsert({ email, last_seen: new Date().toISOString() }, { onConflict: "email" });
        } catch (error) {
          console.error("Presence heartbeat failed:", error);
        }
      }
    };

    // Send immediate heartbeat on mount or email change
    sendHeartbeat();

    // Set up interval for every 30 seconds
    intervalRef.current = setInterval(sendHeartbeat, 30000);

    // Also send heartbeat when user focuses the tab
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        sendHeartbeat();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [email]);

  // This component doesn't render anything
  return null;
}
