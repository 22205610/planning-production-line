"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";

/*
 * Cloudflare Turnstile human check. It renders only when NEXT_PUBLIC_TURNSTILE_SITE_KEY is set,
 * and puts the token in a hidden "captchaToken" field. Supabase verifies the token with the
 * secret key (set in Supabase → Authentication → Attack Protection), so bots cannot register,
 * guess passwords or send reset emails, even by calling the auth API directly.
 * Tokens work once: pass a new `resetKey` after every submission to get a fresh one.
 */

type TurnstileApi = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

let loader: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loader ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile did not load")));
    script.onerror = () => {
      loader = null;
      reject(new Error("Turnstile could not be loaded"));
    };
    document.head.appendChild(script);
  });
  return loader;
}

export function Captcha({ onToken, resetKey }: { onToken: (token: string) => void; resetKey?: unknown }) {
  const container = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  // Controlled by React: a hidden input's value is reset whenever React re-applies its
  // default value, so the token must live in state, not be written into the DOM directly.
  const [token, setTokenState] = useState("");
  const { resolvedTheme } = useTheme();
  const onTokenRef = useRef(onToken);
  useEffect(() => {
    onTokenRef.current = onToken;
  });

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !container.current) return;
    let cancelled = false;
    const setToken = (value: string) => {
      setTokenState(value);
      onTokenRef.current(value);
    };
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !container.current) return;
        widget.current = turnstile.render(container.current, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: resolvedTheme === "dark" ? "dark" : "light",
          size: "flexible",
          callback: (token: string) => setToken(token),
          "expired-callback": () => setToken(""),
          "error-callback": () => setToken(""),
        });
      })
      .catch(() => setToken(""));
    return () => {
      cancelled = true;
      if (widget.current && window.turnstile) window.turnstile.remove(widget.current);
      widget.current = null;
    };
  }, [resolvedTheme]);

  // A token can be used once: get a new one after each submission.
  useEffect(() => {
    if (resetKey === undefined || !widget.current || !window.turnstile) return;
    window.turnstile.reset(widget.current);
    setTokenState("");
    onTokenRef.current("");
  }, [resetKey]);

  if (!TURNSTILE_SITE_KEY) return null;
  return (
    <div className="grid gap-1">
      <div ref={container} className="min-h-[65px]" />
      <input type="hidden" name="captchaToken" value={token} readOnly />
    </div>
  );
}
