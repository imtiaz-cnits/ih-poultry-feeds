"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

const emptySubscribe = () => () => {};

interface PrintModalPortalProps {
  isOpen: boolean;
  children: React.ReactNode;
}

/**
 * Portals a clean, borderless copy of a print voucher/statement directly to
 * document.body (.modal-print-portal) and toggles `body.has-modal-print` so
 * modals, overlays, backdrops, and dashboard chrome never bleed into print,
 * while allowing multi-page tables to split across pages with repeating <thead>.
 */
export function PrintModalPortal({ isOpen, children }: PrintModalPortalProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add("has-modal-print");
    return () => {
      document.body.classList.remove("has-modal-print");
    };
  }, [isOpen]);

  if (!isOpen || !mounted || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div className="modal-print-portal">{children}</div>,
    document.body
  );
}
