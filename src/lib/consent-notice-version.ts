/**
 * The version of the parent's consent notice. Bump it whenever that wording
 * changes (`CONSENT_STATEMENT_TEMPLATE` in consent.ts and `statement` in each
 * language's consent.json). Stored on every consent record so a past consent
 * can be reconstructed against the text actually shown.
 *
 * It sits in its own file, with no imports, so the browser tests can read it
 * (TRAK-867): consent.ts loads the app's translations, which only works inside
 * Vite. App code imports it from consent.ts, which re-exports it.
 */
export const CONSENT_NOTICE_VERSION = '2026-10-19.1'
