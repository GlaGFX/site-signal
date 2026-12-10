/**
 * Collector contract v1: the exact event shape the receiving endpoint accepts.
 * Field names are snake_case on the wire on purpose; do not rename them.
 */

export const DEFAULT_ENDPOINT = "https://app.glasgowgfx.com/api/integrations/sites/events";

export const VISITOR_COOKIE = "gfx_vid";
export const SESSION_COOKIE = "gfx_sid";
export const DEFAULT_CONSENT_COOKIE = "gfx_consent";

/** 13 months, in seconds (browsers cap cookie lifetimes at 400 days). */
export const VISITOR_MAX_AGE = 395 * 24 * 60 * 60;
/** 30 minutes of inactivity ends a session; refreshed on every event. */
export const SESSION_MAX_AGE = 30 * 60;

export const MAX_EVENTS_PER_BATCH = 100;
export const FORWARD_TIMEOUT_MS = 2000;

export type EventType = "pageview" | "form" | "conversion";
export type ConsentState = "granted" | "denied";

export interface Utm {
  source?: string;
  medium?: string;
  campaign?: string;
  term?: string;
  content?: string;
}

export interface ClickIds {
  gclid?: string;
  gbraid?: string;
  wbraid?: string;
  fbclid?: string;
  msclkid?: string;
}

export interface Conversion {
  name: string;
  value_pence?: number;
  currency?: "GBP";
}

export interface SignalEvent {
  event_id: string;
  visitor_id: string;
  session_id: string;
  consent: ConsentState;
  type: EventType;
  path: string;
  url?: string;
  referrer?: string;
  utm?: Utm;
  click_ids?: ClickIds;
  form_id?: string;
  conversion?: Conversion;
  occurred_at: string;
}

export interface SignalBatch {
  events: SignalEvent[];
}

export const UTM_KEYS = ["source", "medium", "campaign", "term", "content"] as const;
export const CLICK_ID_KEYS = ["gclid", "gbraid", "wbraid", "fbclid", "msclkid"] as const;

/** event_id, visitor_id and session_id share this shape. */
export const ID_PATTERN = /^[A-Za-z0-9._:-]{8,64}$/;
export const CONVERSION_NAME_MAX = 60;
export const FORM_ID_MAX = 120;
export const URL_MAX = 2048;
export const PARAM_MAX = 200;
