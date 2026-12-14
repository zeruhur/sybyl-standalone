import { useCallback, useRef, useState } from "react";

export interface StatusApi {
  status: string;
  /** Shows a message until something replaces it (e.g. "generating..."). Also cancels any pending
   * flashStatus auto-clear, which would otherwise blank this message — and hide the Cancel button
   * with it — partway through a long generation. */
  showStatus: (text: string) => void;
  /** Shows a message that clears itself after `ms`. */
  flashStatus: (text: string, ms?: number) => void;
  dismissStatus: () => void;
}

/** The status toast's message. The functions are stable, so long-lived callbacks can hold them. */
export function useStatus(): StatusApi {
  const [status, setStatus] = useState("");
  const timer = useRef<number | undefined>(undefined);

  const showStatus = useCallback((text: string) => {
    window.clearTimeout(timer.current);
    setStatus(text);
  }, []);

  const dismissStatus = useCallback(() => {
    window.clearTimeout(timer.current);
    setStatus("");
  }, []);

  const flashStatus = useCallback((text: string, ms = 4000) => {
    window.clearTimeout(timer.current);
    setStatus(text);
    timer.current = window.setTimeout(() => setStatus(""), ms);
  }, []);

  return { status, showStatus, flashStatus, dismissStatus };
}

/** The message for a caught error, which may not be an Error. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
