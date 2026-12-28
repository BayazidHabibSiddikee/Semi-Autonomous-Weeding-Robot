# Privacy operations

The privacy dialog offers a JSON export for the signed-in account. It asks the player to reauthenticate with Google and requests pages from the authenticated callable. The server derives the owner from the token, checks recent authentication and App Check, and limits reads to the listed user collections. The export covers the user document, career, designs, ledger, field sessions, active session state, notes, preferences and order receipts. Update both collection lists and the export tests when adding a user collection. Browser-only data is separate and can be removed using the browser's site-data settings.

## Account deletion

The operator handles cloud deletion after verifying the requester's identity and reviewing any retention obligations. Configure and monitor the privacy contact in the release preflight. This workflow removes the Firebase Auth user and the `users/UID` Firestore tree. Review backups, logs, other services and any legally retained records separately. It does not delete data held by third-party providers.

Use an operator-controlled environment with Application Default Credentials and access to the intended project and named database. Verify the project, database and UID independently before each command. Commands below are examples and must be filled in with the verified values.

```bash
node functions/erase-account.cjs --project PROJECT --database DATABASE --uid UID
node functions/erase-account.cjs --project PROJECT --database DATABASE --uid UID --phase prepare --confirm PROJECT/UID
```

Preparation creates a server-side lock, disables the authentication account and revokes refresh tokens. The lock denies client access and career callables. Wait at least 65 minutes after successful preparation before erasing. This allows previously issued ID tokens to expire. The account is unavailable during this period. Do not re-enable the account or remove its lock manually.

```bash
node functions/erase-account.cjs --project PROJECT --database DATABASE --uid UID --phase erase --confirm PROJECT/UID
```

Erasure recursively deletes the user's Firestore tree and then deletes the Auth user. If a step fails, retain the lock, inspect the error and retry the erase phase. The operation is irreversible. Run only one operator workflow per UID at a time. Once completed, retain the minimal lock for at least 24 hours, then remove it with the cleanup phase.

```bash
node functions/erase-account.cjs --project PROJECT --database DATABASE --uid UID --phase cleanup --confirm PROJECT/UID
```

Record request handling in the operator's restricted system according to the retention policy. Confirm deletion and communicate any retained data or backup expiry to the requester. Test the workflow in staging with a disposable account before launch. The automated emulator test uses a simulated Auth service and does not establish live IAM permissions.

Run `npm run test:account-erasure` with the Firestore emulator JAR available. Run `npm run test:named-rules` to verify the lock against the named database rules.
