import { useRef } from "react";

type AutoFocusHandler = ((event: Event) => void) | undefined;

/**
 * Radix returns focus only to its own Trigger element. Dialogs and sheets opened from state (a table
 * row, a button that sets state) dropped focus on <body> when closed, so keyboard users lost their place.
 * This remembers what had focus when the dialog opened (Radix calls onOpenAutoFocus before it moves
 * focus inside) and puts focus back there on close.
 */
export function useReturnFocus(onOpenAutoFocus: AutoFocusHandler, onCloseAutoFocus: AutoFocusHandler) {
  const opener = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus: (event: Event) => {
      const active = document.activeElement;
      opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
      onOpenAutoFocus?.(event);
    },
    onCloseAutoFocus: (event: Event) => {
      onCloseAutoFocus?.(event);
      if (event.defaultPrevented) return;
      const el = opener.current;
      if (el?.isConnected) {
        event.preventDefault();
        el.focus();
      }
    },
  };
}
