declare global {
    interface Window {
        gfxSignal?: {
            conversion: (name: string, valuePence?: number) => void;
        };
    }
}
export interface GfxSignalProps {
    /** Same-origin collector path. Default "/api/gfx/e". */
    endpoint?: string;
    /** Send a "form" event on every form submit (form id or name only, never values). Default true. */
    trackForms?: boolean;
    /** Conversion name to record when a tel: link is clicked, e.g. "call_click". Default off. */
    telClickConversion?: string;
}
/**
 * Drop into the root layout once. Sends a pageview on load and on every App
 * Router navigation, optional form-submit and tel: click events, and exposes
 * window.gfxSignal.conversion(name, valuePence?).
 */
export declare function GfxSignal({ endpoint, trackForms, telClickConversion }: GfxSignalProps): import("react").JSX.Element;
