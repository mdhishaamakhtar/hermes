"use client";

import { useEffect } from "react";
import { forgetUnsavedChanges } from "@/components/LeaveGuard";
import { onUnauthorized } from "@/lib/api";
import { clearStoredAuthToken, getStoredAuthToken } from "@/lib/auth";
import { leaveTo } from "@/lib/leave";

/**
 * Ends the organiser's session on this device. The cookie always goes with
 * the token: proxy.ts turns anyone still carrying it away from the login
 * page, so one left behind would lock its owner out.
 */
function endSession(href: string) {
  clearStoredAuthToken();
  forgetUnsavedChanges();
  leaveTo(href);
}

export function signOut() {
  endSession("/");
}

function sendToLogin() {
  const { pathname, search } = window.location;
  endSession(`/auth/login?next=${encodeURIComponent(pathname + search)}`);
}

/**
 * For every page only an organiser may use. proxy.ts turns away requests
 * without the cookie; this catches the rest, a token that expired mid-visit
 * or went missing, and brings the organiser back here after signing in.
 */
export function useOrganiserGuard() {
  useEffect(() => {
    if (!getStoredAuthToken()) {
      sendToLogin();
      return;
    }
    return onUnauthorized(sendToLogin);
  }, []);
}
