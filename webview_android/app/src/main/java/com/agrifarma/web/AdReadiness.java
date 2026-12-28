package com.agrifarma.web;

/** Tracks consent and SDK readiness independently across privacy changes. */
final class AdReadiness {
    private boolean consentUpdated, consentAllowed, privacyOpen, initializing, initialized;
    void updateConsent(boolean allowed) { consentUpdated=true; consentAllowed=allowed; }
    boolean hasConsentUpdate() { return consentUpdated; }
    boolean beginPrivacy() {
        if (!consentUpdated || privacyOpen) return false;
        privacyOpen=true;
        return true;
    }
    void endPrivacy() { privacyOpen=false; }
    boolean beginInitialization() {
        if (!consentUpdated || !consentAllowed || privacyOpen || initializing || initialized) return false;
        initializing=true;
        return true;
    }
    void finishInitialization() { initializing=false; initialized=true; }
    boolean canRequest() { return consentUpdated && consentAllowed && initialized && !privacyOpen; }
}
