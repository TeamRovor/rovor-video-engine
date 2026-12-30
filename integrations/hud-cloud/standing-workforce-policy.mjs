// Exact owner-approved until-STOP authorization, represented by the same
// safe integer timestamp used by the established lease and receipt guards.
export const CONTINUOUS_SERIES_UNTIL=253402214399999;
export const continuousSeriesExpiry=expiresAt=>expiresAt===CONTINUOUS_SERIES_UNTIL;
