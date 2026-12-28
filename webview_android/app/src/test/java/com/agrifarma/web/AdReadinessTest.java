package com.agrifarma.web;

import org.junit.Test;
import static org.junit.Assert.*;

public class AdReadinessTest {
    @Test public void consentMustBeResolvedBeforeInitialization() {
        AdReadiness state = new AdReadiness();
        assertFalse(state.canRequest());
        assertFalse(state.beginInitialization());
        state.updateConsent(false);
        assertFalse(state.beginInitialization());
        state.updateConsent(true);
        assertTrue(state.beginInitialization());
        assertFalse(state.beginInitialization());
        assertFalse(state.canRequest());
        state.finishInitialization();
        assertTrue(state.canRequest());
    }
    @Test public void privacyChangesBlockAdsAndAllowRecovery() {
        AdReadiness state = new AdReadiness();
        assertFalse(state.beginPrivacy());
        state.updateConsent(true);
        assertTrue(state.beginInitialization());
        state.finishInitialization();
        assertTrue(state.beginPrivacy());
        assertFalse(state.beginPrivacy());
        assertFalse(state.canRequest());
        state.updateConsent(false);
        state.endPrivacy();
        assertFalse(state.canRequest());
        state.updateConsent(true);
        assertTrue(state.canRequest());
        assertFalse(state.beginInitialization());
    }
    @Test public void firstConsentCanBeGrantedFromPrivacyOptions() {
        AdReadiness state = new AdReadiness();
        state.updateConsent(false);
        assertTrue(state.beginPrivacy());
        state.updateConsent(true);
        assertFalse(state.beginInitialization());
        state.endPrivacy();
        assertTrue(state.beginInitialization());
    }
}
