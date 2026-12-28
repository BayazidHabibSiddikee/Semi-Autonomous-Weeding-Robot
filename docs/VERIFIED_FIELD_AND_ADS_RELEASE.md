# Verified Field and advertising release checklist

## Cloud career

1. Build and run `npm run check:release`, `npm run test:field-emulator` and `npm run test:field-browser-parity`. The parity test requires Chromium on PATH or `CHROMIUM_PATH`. The latter starts an isolated demo Firestore emulator using the JAR at `FIRESTORE_EMULATOR_JAR` or the cached Firebase emulator path. Java must support that JAR.
2. Configure a Firebase web App Check provider for the staging domain. Set `VITE_FIREBASE_APPCHECK_SITE_KEY` to its public reCAPTCHA v3 site key. Register the domain and configure verification in the Firebase console. Never commit private credentials.
3. Deploy the generated Functions bundle and deny-write Firestore rules to staging. Set the correct `FIRESTORE_DATABASE_ID`. Verify real signed-in, verified-email callable requests with App Check, and confirm unauthenticated and invalid-token requests fail.
4. Set `VITE_SERVER_ECONOMY_ENABLED=true` for the staging web build. Start a pristine career, plant and water a tomato crop in the planner, complete and sell a verified tomato harvest, then unlock and sell each additional crop, complete a patrol, advance levels and unlock stages. Verify a browser reload resumes the same cloud career. Repeat on target browsers and touch/controller devices.
5. Test expired, replayed, modified, oversized and early submissions under load. Monitor function costs and error rates. The current protocol allows 24 completed sessions and 48 new sessions per UTC day, with one active session, a 15-minute expiry and a maximum of 6,000 fixed ticks. Configure Firestore TTL on `fieldSessions.deleteAfter` for 30-day session cleanup. Ledger receipts remain in the ledger.
6. Preserve existing local saves. A matching local cloud checkpoint may reconnect to its authenticated owner. Other progressed local saves use the explicit archive-and-switch flow described in [Cloud career migration](CLOUD_CAREER_MIGRATION.md). The client checkpoint is a convenience and never authorizes a wallet balance. Legacy server profiles still require operator migration.

Verified Field protocol version 5 uses MechaCore v3 WebAssembly in both the browser and Cloud Functions. Each 50 ms input advances three 60 Hz physics steps. A steering feedback controller brakes residual yaw. The fixed starter rover uses estimated mass, wheel geometry, torque, traction, rolling resistance, battery capacity and tool draw. The field engine resolves obstacle contacts and crop interactions after each input interval. Server sessions from earlier versions must expire or be replaced when deploying version 5. Publish the web build and Functions bundle together.

The shared field engine is a game simulation. Verified sessions use a starter rover or a validated Studio design, a selected crop plot, a 3D orbit view and a top-down fallback. Eight crops unlock sequentially across five farm stages. The server checks the stage and binds the crop, plot and country to the session before crediting its inventory. The 12 plots unlock across the five stages. Plot and country soil coefficients are illustrative game estimates used for traction and rolling resistance. Crop prices and unlock stages come from `functions/cropCatalog.json`. Plot geometry and soil estimates come from `functions/fieldPlots.json` and `functions/fieldSoils.json`. The full 3D Farm World remains local practice. Studio designs and programs can use the separate verified session described below. Physical calibration and real-device validation remain required.

## Advertising

1. Obtain approved publisher accounts and create the intended units. Configure a Google-certified consent management platform for the deployment. Install its official TCF stub and script before the app loads in `index.html`. Configure Google Advertising Products as a vendor and provide the CMP's privacy-settings entry point. Configure other regional consent signals with the CMP as required.
2. Set `VITE_ADSENSE_CLIENT` and `VITE_ADSENSE_LEARNING_SLOT` for the optional learning-page display unit. It is separated from game controls. Disable automatic placements that would put ads near game controls.
3. Configure either the Google Ad Manager rewarded unit or the H5 Games client and optional AdMob rewarded slot using the variables in `.env.example`. The H5 Games client and display publisher ID must match when both use AdSense. AdMob routing requires a supported Android WebView integration and its native setup. The existing native Android app is not that wrapper.
4. Test with provider-approved test configuration and a real CMP. The app currently requires an explicit completed TCF signal for Google vendor 755 and purposes 1 and 2 before loading advertising scripts. Without it, ads stay off. Check consent withdrawal, no-fill, cancellation, and one completed ad per hint. Keep all hints optional and the game playable without ads.
5. Review publisher policies, age-appropriate treatment, privacy disclosures and consent with the responsible publisher before enabling live ads. The consent gate alone does not establish legal compliance or publisher approval.

Reference guidance is available from [Google’s consent requirements](https://support.google.com/adsense/answer/13554116), [ad placement policies](https://support.google.com/adsense/answer/1346295), [display units](https://support.google.com/adsense/answer/9274025), and the [IAB TCF API specification](https://github.com/InteractiveAdvertisingBureau/GDPR-Transparency-and-Consent-Framework/blob/master/TCFv2/IAB%20Tech%20Lab%20-%20CMP%20API%20v2.md).

## Full career verification

Run `npm run test:career-journey` to play the ten-level career through the emulator using real field traces, sales, equipment purchases, land deeds, robot graph checks and a month settlement. The test advances only the emulator quota dates and session start timestamps to avoid waiting multiple days. It also exercises each newly unlocked crop and rejects locked crops. The design document is an editor-generated fixture. Live authentication, App Check and actual player pacing still require staging tests.

## Plot picker checks

The plot picker supports pointer selection, arrow-key focus and standard gamepad directional navigation with A to select. Preview screenshots at [phone width](images/farm-plots-390.png) and [desktop width](images/farm-plots-1280.png) show the fully unlocked map. Physical controller and device testing remains part of staging.

## Studio robots in Verified Field

Protocol 5 supports the starter rover and saved Studio builds. Select a design before starting a session. Manual mode drives and operates the installed tool directly. Assisted mode lets the player drive while the graph controls the tool. Program mode accepts only the enable control and executes the graph for drive, steering and tool commands. Hold F, the on-screen enable button or controller A to enable the program. The Studio template **Verified Field Harvest** uses the Field Route Controller and vision to follow the field route.

The server reads the player's saved design, checks unlocked parts, connectivity, stance, battery, required tool, typed wires and program limits, then recalculates physical properties. It hashes and stores a snapshot in the session. Later edits cannot change the session. Custom mass, wheel geometry, torque, battery and tool power affect the shared simulation. The field uses a four-metre-per-map-unit conversion and a 2.4 m/s speed cap. Vision and localization are idealized simulated signals. The route controller uses the known field map. These results do not certify hardware performance or safety.

Deploy the web build and Functions bundle together. Replace any active sessions from older protocol versions. Verify a custom manual harvest, an assisted harvest, and the autonomous template in staging. Test real controllers and touch input, and calibrate sensor, drivetrain and soil models against hardware before claiming physical accuracy.

See [Crop care and harvests](CROP_GROWTH.md) for batch validation, recovery and migration details.
