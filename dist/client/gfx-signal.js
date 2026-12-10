"use client";
import { jsx as _jsx } from "react/jsx-runtime";
import { Suspense, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation.js";
import { gfxConversion, setCollectorPath, trackForm, trackPageview } from "./send.js";
const IGNORE_SELECTOR = "[data-gfx-ignore]";
function formIdOf(form) {
    // getAttribute, not form.id: an input named "id" would shadow the property.
    return form.getAttribute("id") || form.getAttribute("name") || "unnamed";
}
function PageviewTracker() {
    const pathname = usePathname();
    const search = useSearchParams();
    const last = useRef(null);
    const key = `${pathname}?${search?.toString() ?? ""}`;
    useEffect(() => {
        if (last.current === key)
            return; // StrictMode double-run, or no real change
        const first = last.current === null;
        last.current = key;
        trackPageview(first ? document.referrer || undefined : undefined);
    }, [key]);
    return null;
}
/**
 * Drop into the root layout once. Sends a pageview on load and on every App
 * Router navigation, optional form-submit and tel: click events, and exposes
 * window.gfxSignal.conversion(name, valuePence?).
 */
export function GfxSignal({ endpoint, trackForms = true, telClickConversion }) {
    setCollectorPath(endpoint ?? "");
    useEffect(() => {
        window.gfxSignal = { conversion: gfxConversion };
        function onSubmit(e) {
            const form = e.target;
            if (!(form instanceof HTMLFormElement) || form.closest(IGNORE_SELECTOR))
                return;
            trackForm(formIdOf(form));
        }
        function onClick(e) {
            if (!telClickConversion || !(e.target instanceof Element))
                return;
            const link = e.target.closest("a[href]");
            if (!link || link.closest(IGNORE_SELECTOR))
                return;
            if (link.getAttribute("href")?.trim().toLowerCase().startsWith("tel:"))
                gfxConversion(telClickConversion);
        }
        if (trackForms)
            document.addEventListener("submit", onSubmit, true);
        if (telClickConversion)
            document.addEventListener("click", onClick, true);
        return () => {
            document.removeEventListener("submit", onSubmit, true);
            document.removeEventListener("click", onClick, true);
        };
    }, [trackForms, telClickConversion]);
    return (_jsx(Suspense, { fallback: null, children: _jsx(PageviewTracker, {}) }));
}
