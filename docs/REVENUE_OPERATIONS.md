# Revenue operations

AgriFarma is free to play. The web client supports an optional AdSense learning-page unit and an opt-in rewarded hint through Google Ad Manager or H5 Games. A completed rewarded ad unlocks one hint for the current objective. Players can complete objectives without ads. The H5 Games route can use a configured AdMob slot in a supported Android WebView. The separate native Android app does not automatically inherit that integration.

## Launch checklist

1. Obtain approval for the appropriate publisher products and configure real ad units. Set the variables documented in `.env.example`. Keep test ads enabled during integration testing.
2. Configure a certified consent management platform and privacy settings. The consent gate must receive the required Google vendor and purpose signals before ad scripts load. Check withdrawal, no-fill, dismissal and completed-view behavior on staging.
3. Review age treatment, publisher policies, app store requirements and privacy disclosures for the actual audience. Keep display ads away from play controls. Publish the required publisher authorization files for the chosen distribution.
4. Verify real provider reporting in each approved account. Review ad placement, opt-in and completion trends alongside learning and retention. Avoid placing extra ads on every action.
5. Track hosting, database, support and content costs. Reconcile estimated earnings with the provider's finalized statements and payments. Taxes, fees, refunds and currency conversion need separate accounting.

No publisher account, live fill, revenue or payout has been verified by the local build.

## Local reporting

Export daily, placement-level reports from the publisher dashboards. Normalize their columns into the format below. Use one row per date, provider, placement and currency. Do not include account identifiers or player data. Supported provider names are `adsense`, `gam` and `admob`.

```csv
date,provider,placement,currency,requests,matchedRequests,impressions,clicks,estimatedEarnings
```

Dates use YYYY-MM-DD. Amounts use decimal currency units without symbols or separators, up to six decimal places. Leave requests and matchedRequests blank when the provider does not supply comparable metrics. Use consistent time zones and reporting definitions across exports. Do not include account totals alongside placement rows. Avoid counting the same inventory in both GAM and another provider export.

An optional costs file uses this header.

```csv
date,category,currency,amount
```

Run the report with your normalized files.

```bash
npm run revenue:report -- --input ads.csv --costs costs.csv
npm run revenue:report -- --input ads.csv --json
```

The report calculates estimated eCPM from earnings and impressions. Fill uses matched requests divided by requests only when all rows in the group provide both values. Missing or zero denominators produce an unavailable metric. Currencies remain separate. The operating result subtracts only recorded costs, so it may omit expenses. Compare matching date ranges and currencies before interpreting it. Estimated earnings are not finalized payouts.

The tool runs locally and does not fetch publisher reports or transmit files. Use the provider dashboards as the source of truth for finalized earnings and payment status. Run `npm run test:revenue` for the reporting tests.

## Privacy settings and launch configuration

For Google Privacy & Messaging, publish a consent message assigned to the
actual site in the publisher dashboard. Review Auto ads settings before
enabling `VITE_GOOGLE_CMP_TAG_ENABLED=true`. This opt-in loads Google's standard
AdSense tag on page startup so the published message can initialize. It is
disabled by default. The tag may serve Auto ads if enabled in the account, so
disable unwanted Auto ads placements there before launch. The app's explicit
reward and display placements still require its consent gate.

Google documents the tag and messaging behavior in the
[Privacy & Messaging API guide](https://developers.google.com/funding-choices/fc-api-docs).
The regional decision hook described below remains required where applicable.
Verify actual consent, refusal and revocation on the published domain.

The app footer links to the privacy notice and settings. Set `VITE_PRIVACY_CONTACT_EMAIL` to the operator's monitored contact address. Set `VITE_PRIVACY_CMP=google` when Google Privacy & messaging is configured, or `custom` when your certified CMP exposes `window.agrifarmaOpenPrivacySettings()`. The custom function may return a promise. Install the chosen CMP's official bootstrap separately before any advertising code. The Google option uses the documented consent API queue and revocation message. It reports an error if the provider does not respond.

Review and customize the notice for the actual operator, data retention, service providers, age groups and applicable jurisdictions before publishing. The notice is a starting point and does not establish legal compliance. Verify consent withdrawal, regional opt-outs and no-ad play with the live CMP. Google documents the [Privacy & Messaging API](https://developers.google.com/funding-choices/fc-api-docs) and [consent revocation](https://support.google.com/adsense/answer/10959060).

The Firebase CLI configuration explicitly targets the named database in `firebase-applet-config.json`. If you change projects or databases, update `firebase.json`, the web configuration and the Functions `FIRESTORE_DATABASE_ID` together. Review the target with `--project` before deploying rules. See the [Firebase CLI database configuration](https://firebase.google.com/docs/cli#multiple-firestore-databases).

## Release preflight

Run `npm run release:preflight` with the production Vite environment files or exported variables in place. Set `AGRIFARMA_RELEASE_PROJECT_ID` to the intended Firebase project. Set `FIRESTORE_DATABASE_ID` in `functions/.env` or `functions/.env.<projectId>`. Supply the publisher-authorized `public/ads.txt` record. The check requires a rewarded provider. The learning display slot is optional. It checks configuration and matching IDs without contacting any provider or printing values.

For a separately prepared environment file, run `npm run release:preflight -- --env-file path/to/file`. Ensure the actual Vite build uses the same values. The default check follows the production Vite file precedence. Project-specific Functions values override the common Functions file.

Run `npm run test:named-rules` to exercise the configured named database against the local Firestore emulator. Run `npm run test:privacy-browser` with Chromium installed to check the dialog and a simulated consent provider. These checks do not verify publisher approval, a live CMP, deployed rules or revenue.

Google's revocation API reopens the European consent message. Keep Google's regional opt-out messaging configured where applicable and verify its own US state entry point in staging. A custom provider must implement the applicable regional choices through its operator hook. Test both acceptance and withdrawal with the actual provider before launch.

### Regional advertising decisions

When the CMP explicitly reports `gdprApplies: false`, the app requires an additional affirmative regional decision. An operator integration can expose the synchronous function `window.agrifarmaRegionalAdsAllowed()`, returning true only after the CMP has resolved all applicable regional choices. Dispatch `agrifarma-ad-privacy-changed` on the window whenever that decision changes. Missing, pending or failed decisions keep ads off. The hook must use the certified provider's actual signals, including applicable opt-outs. Validate the integration with real regional test cases. Google and other advertising scripts must also receive the provider's current consent signals.

Cloud data export and operator-managed account erasure are documented in [Privacy operations](PRIVACY_OPERATIONS.md). Verify the live authentication, IAM and named-database rules in staging before accepting real requests.

### Rewarded hint lifecycle

The GAM adapter filters events by the requested slot. It waits for both a grant and closure, allowing a brief grace period when closure arrives first. A closed slot without a grant earns no hint. The H5 adapter records the viewed event and resolves after the placement ends. Neither adapter awards Farm Coins or advances the career.

Run `npm test -- --run tests/rewardedHintAds.test.ts` to exercise simulated grant order, unrelated slots, dismissal and no-fill. Verify actual delivery, consent and event timing with approved provider test configuration in staging. See the [GPT reference](https://developers.google.com/publisher-tag/reference) and [Ad Placement API callbacks](https://developers.google.com/ad-placement/apis/adbreak).

### Cloud economy request controls

Successful market commands are capped at 240 per account per UTC minute. Replaying an already recorded action does not consume the quota. New ledger entries bind the action ID to a fingerprint of the command and its relevant parameters. Server-owned reward and field ledger prefixes are reserved. Legacy entries without fingerprints remain replayable for compatibility. This bounds successful writes, not all incoming requests or infrastructure costs. Configure cloud monitoring, budgets and abuse controls for rejected traffic as part of staging.

## Break-even planning

Copy [the example scenario](revenue-forecast.example.json) and replace its illustrative assumptions with your own. Run

```bash
npm run revenue:forecast -- --input docs/revenue-forecast.example.json
npm run revenue:forecast -- --input scenario.json --json
```

Use one currency throughout. Daily active users represent an average over the selected number of days. Each placement has opportunities per active user per day, the fraction that becomes a request, fill rate, and the fraction of filled requests that becomes an impression. Rates range from 0 to 1. For rewarded placements, completion rate is the fraction of impressions that earns a reward. It affects the completed-reward estimate. Net eCPM is assumed publisher revenue per 1,000 impressions. Fixed monthly costs and variable cost per 1,000 active-user days are entered separately.

The break-even estimate assumes constant rates and linear variable costs. A null result means positive fixed costs cannot be covered at the assumed contribution per user. Run low, base and high scenarios with your own values. These forecasts do not predict approval, fill, payouts or actual profit. Compare them with the historical reporting tool once approved provider data is available. Run `npm run test:forecast` to verify the calculations.

## Android web game host

The standalone [Android host](../webview_android/README.md) can serve the deployed game with native AdMob rewarded hints and UMP privacy controls. It uses test IDs in debug builds and requires configured publisher IDs and audience flags for release builds. Web display ads are suppressed in the host. This is separate from the legacy native robotics app.

Web rewarded requests also stop when advertising consent is withdrawn, including while a provider script is loading. Automated tests cover cancellation and matching callbacks. Verify actual UMP messages, ad delivery and dismissal on devices before publishing. No live publisher account or payment has been verified.

## Optional first-party product metrics

The app can collect opt-in counts of page sessions, requested hints, granted hints, unavailable or cancelled hints, and completed career levels. The privacy dialog offers a separate unchecked choice. Turning it off stops future sends and invalidates sends still waiting for initialization. A request already transmitted cannot be recalled. Other open tabs observe the preference change.

Enable `VITE_PRODUCT_METRICS_ENABLED=true` in the web build and `AGRIFARMA_PRODUCT_METRICS_ENABLED=true` in Functions only after reviewing the audience, applicable privacy requirements, retention and cloud costs. App Check must be configured. Metrics are disabled by default and do not affect rewards, gameplay or advertising consent. The Android host uses the same web setting and requires a working App Check configuration in its WebView.

The callable accepts only allowlisted event names, platform and level numbers plus random per-tab session and event IDs. Metrics records contain daily sharded counters and short-lived deduplication state keyed by a hash of the session ID. No account ID, images, text, ad clicks or model tokens are stored in these records. Firebase may process authentication and request metadata in transit and infrastructure logs may contain metadata. Review provider logging and retention. Configure Firestore TTL on `productMetricSessions.expiresAt` for the named database and set a retention policy for `productMetricsDaily` shards. Client-reported counts can be inaccurate or manipulated. App Check, per-session limits and instance caps reduce abuse but do not replace budget alerts and service quotas.

With authorized Application Default Credentials, operators can read up to 31 days of counters using an explicit project and database.

```bash
npm run metrics:report -- --project PROJECT_ID --database DATABASE_ID --from 2026-12-01 --to 2026-12-31
```

The report separates web and Android. Sessions represent opted-in page loads, not unique people or daily active users. A grant ratio is descriptive and may cross reporting boundaries. These counts do not establish ad impressions, fill, eCPM, earnings or payouts. Reconcile actual money using publisher exports and `revenue:report`. Do not infer total player behavior from the opt-in sample.

Run `npm run test:metrics` and `npm run test:metrics-emulator` for validation, deduplication, transaction and report checks. The emulator test invokes the handler directly and does not verify deployed App Check. Verify opt-in, withdrawal, cross-tab changes, live callable transport and reporting permissions in staging.

## Finalized earnings and payout reconciliation

The daily ad report uses estimated earnings. To reconcile provider statements and bank receipts, prepare a separate ledger using the [illustrative example](payout-reconciliation.example.csv).

```bash
npm run revenue:reconcile -- --input payouts.csv --costs costs.csv
npm run revenue:reconcile -- --input payouts.csv --json
```

Use the columns `date,provider,account,currency,kind,reference,amount`. Provider names are `adsense`, `gam` and `admob`. Use a non-identifying account alias. References must be unique within each provider, account, currency and kind. Use the same reference for a sent payout and its bank receipt. Do not include bank account numbers or personal information.

| Kind | Meaning |
| --- | --- |
| opening_balance | Provider balance before activity on the opening date |
| finalized_earnings | Earnings finalized by the provider during the period |
| adjustment | Signed provider adjustment, including deductions |
| payout_sent | Payout deducted from the provider balance during the period |
| payout_in_transit | Payout sent before the opening balance and still awaiting receipt |
| bank_received | Amount actually received in the bank |
| closing_balance | Provider's reported balance after the period's activity |

Amounts support six decimal places. Opening and closing balances and adjustments may be negative. Enter one opening and optionally one closing balance per account and currency. Include all activity between them. A carried payout is matched to a receipt without subtracting it from the provider balance again. Use a single receipt per payout reference. Investigate amount mismatches, pending payments, unmatched receipts and date mismatches against the original statements. Split payments, bank fees and currency conversions require manual reconciliation.

Calculated provider balance equals opening balance plus finalized earnings and adjustments, less payouts sent during the period. The report compares it with the reported closing balance when supplied. Bank cash less recorded costs uses receipt dates and the supplied cost rows. It is a partial cash view and does not establish accounting profit. Currencies stay separate. The tool does not fetch statements, verify bank deposits or initiate payments.
