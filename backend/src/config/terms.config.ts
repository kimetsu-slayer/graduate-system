export const CURRENT_TERMS_VERSION = "1.0";

export function hasAcceptedCurrentTerms(user: {
  hasAcceptedTerms?: boolean | null;
  termsVersion?: string | null;
}): boolean {
  return Boolean(user.hasAcceptedTerms) && user.termsVersion === CURRENT_TERMS_VERSION;
}
