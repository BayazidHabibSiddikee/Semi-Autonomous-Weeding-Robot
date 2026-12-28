# Cloud career migration

When secure server economy is enabled, a verified signed-in player connects to a server-owned career. A matching checkpoint can reconnect automatically. A progressed local save without a matching checkpoint stays active locally until the player explicitly chooses to switch.

The switch panel shows the cloud level, stage and coin balance. Players can download a local JSON backup, keep the local career, or confirm an archive and switch. The client fetches the current cloud profile again, checks the account and profile version, and stops if the profile changed. It writes and verifies a separate local archive before activating the server profile. Storage failures stop the switch. Local coins and milestones are never uploaded as authoritative rewards.

Archives contain the local career, designs and ledger. They can be downloaded or deleted with confirmation in the same browser. Browser storage can be cleared by the browser or user. Keep a downloaded copy if needed. Archive import and restoring a local career from an archive are not implemented. Existing cloud profiles with an older server schema need an operator-led migration before use.

Conflicting local and cloud robot designs are retained under separate IDs where space permits. The editor holds at most 24 designs and the cloud query loads up to 20. Malformed cloud designs are skipped. Export important designs before switching accounts or clearing browser storage.

## Verification

Run `npm run check:release` for migration, archive and design merge tests. For staging, enable the server economy and sign in with a verified account. Progress locally first, review the cloud profile and download a backup. Test keeping local, switching, reloading, signing out and signing back into another account. Check that the cloud wallet never receives local coins. Repeat with browser storage full and with the account changed during the switch. Verify the server profile and receipts in the staging database.

Historical local ledger entries are archived on a switch. A newly connected cloud career starts with an empty local receipt view unless it already has a matching checkpoint. Server receipts remain in the server ledger.
