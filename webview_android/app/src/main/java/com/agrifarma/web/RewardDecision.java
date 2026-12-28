package com.agrifarma.web;

/** A hint is eligible only after the SDK has reported both events. */
final class RewardDecision {
    private boolean earned;
    private boolean dismissed;
    void onEarned() { earned = true; }
    void onDismissed() { dismissed = true; }
    boolean canGrant() { return earned && dismissed; }
}
