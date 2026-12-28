package com.agrifarma.web;

import org.junit.Test;
import static org.junit.Assert.*;

public class RewardDecisionTest {
    @Test public void earnsBeforeDismissal() {
        RewardDecision decision = new RewardDecision();
        decision.onEarned();
        assertFalse(decision.canGrant());
        decision.onDismissed();
        assertTrue(decision.canGrant());
    }
    @Test public void dismissalAloneDoesNotEarn() {
        RewardDecision decision = new RewardDecision();
        decision.onDismissed();
        assertFalse(decision.canGrant());
        decision.onEarned();
        assertTrue(decision.canGrant());
    }
}
