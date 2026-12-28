# AgriFarma Implementation and Release Plan

Start with the [launch checklist](docs/LAUNCH_HANDOFF.md) for publisher inputs, low-memory checks, and the remaining live tests.


This plan treats the current React, Vite, and Three.js app as the first playable browser release. The ten-level career and Farm Coin economy exist in prototype form; the gates below describe what must be completed before calling the product production-ready.

## Product promise

Players learn practical engineering and farming by building robots, programming sensors and tools, testing their designs, and using them to solve progressively harder farm problems. Progress advances one level at a time. Ads are optional; learning and the main career remain playable without watching ads.

Core loop: learn a concept → build or program a bot → test it → complete farm work → sell actual crops → pay operating costs → invest in equipment or land → unlock the next level.

## Release sequence and gates

### 0. Product foundation

- Keep the browser app as the first target; prioritize low-friction play on desktop and touch devices.
- Keep level unlock requirements and rewards in a shared catalog used by both the browser and callable economy backend. (Implemented for career levels; tutorial steps and learning objectives still need catalog-level integration.)
- Write a save schema version and migration policy; make level completion, purchases, harvests, and sales auditable transactions.
- Separate game estimates from validated engineering results in every UI and export.

**Gate:** a new player can start a clean save, understand the first objective, and resume that save after reopening the app.

### 1. Sequential career vertical slice

- Polish Levels 1–3 end to end: prepare a small plot, plant/grow/harvest, sell stock, buy a part, assemble a rover, test it, and buy the next land expansion.
- Require explicit completion before the next career level becomes available. Show one current objective set and a clear preview of the next unlock.
- Add beginner explanations at the moment each concept appears: torque, traction, sensor input, simple logic, crop yield, and operating costs.
- Include gentle recovery paths for failed missions and low cash. Do not permit irreversible soft locks.

**Gate:** observed first-time players can finish the opening loop without developer help and can explain what unlocked their next level.

### 2. Touch controls and game feel

- Desktop: WASD/arrow drive, mouse camera, keyboard shortcuts, gamepad navigation, remapping, and pause.
- Touch: left-side drive pad, right-side camera drag, large contextual tool buttons, safe-area spacing, and an adjustable sensitivity setting.
- Builder: snap placement, clear rotate controls, undo/redo, part search/categories, connection feedback, and a one-tap test/deploy path.
- Add readable feedback for weight, power, traction, crop damage, battery, and collisions; keep HUD scalable and accessible.

**Current implementation:** the field drive pad now has larger hold controls for steering, tool use, and emergency stop/recovery. Standard-mapped browser gamepads can drive with the left stick, use the tool with A, and toggle the E-stop with B. Stick input uses a radial deadzone, combines with keyboard/touch input, and clears on focus loss; after focus returns or a dialog closes, held inputs wait for neutral. Open dialogs support D-pad/left-stick focus movement, A activation, B close, visible focus, and keyboard Tab trapping; keyboard navigation of the career dialog was manually checked, but gamepad hardware behavior still needs testing. A connected controller name and mapping status are shown. The current career objective and progress stay visible in a responsive strip that opens the objective panel; the compact career tabs were visually checked at desktop and 390 px. Gamepad rebinding, touch camera sensitivity/drag verification, and the full cross-device task test remain open.

**Gate:** core farm and builder tasks are completable with mouse/keyboard, gamepad, and touch; critical UI stays reachable on narrow screens.

### 3. Physics and challenge

- Add a fixed-step simulation interface and browser-compatible rigid-body engine only after a small benchmark proves it runs on target phones.
- Implement and tune rover mass, center of gravity, wheel radius, motor torque, suspension, friction, slope rollover, collision, and battery draw.
- Model soil as a gameplay system with moisture, compaction, slope, and wheel slip. Label these as calibrated game models unless validated against measured hardware.
- Build hurdles that teach one idea at a time: loose soil, mud, slopes, narrow rows, obstacles, battery limits, sensor noise, and weather. Failure should explain the cause and suggest a new experiment.

**Current prototype:** deployed snap-grid bots now use a fixed 60 Hz differential-drive model that reads catalog mass, axle torque, wheel radius, track and wheelbase, regional slope/traction, soil/weather resistance, and estimated battery capacity. Their Robot Studio graph receives field-derived weed and obstacle observations, solid field hazards can stop the bot, and a programmed laser now treats the nearest weed inside a narrow forward tool corridor over accumulated exposure. Weed removal updates the local career and local coin ledger; cloud career mode rejects this client-side result. Verified Field provides a separate server-replayed path for harvest and patrol. This remains an educational game model with catalog assumptions, simple obstacle geometry, and uncalibrated motor/soil parameters; it is not a validated rigid-body solver or digital twin.

**Gate:** repeatable simulation outcomes, stable frame rate on agreed target devices, and no claim of real-world validation without calibration evidence.

### 4. Learn and experiment hub

- Add playlists by topic: robotics basics, mechanics, electronics, computer vision, machine learning, sensors, control, ROS, and sustainable farming.
- Each resource links to a short in-game exercise and a completion record; curate public links and show source, author, and last-reviewed date.
- Implemented prototype: Learning Playlists provides ordered paths for farm-robot engineering (Career Level 1), robotics/ROS 2 (Level 2), and field vision/ML (Level 3). Later paths remain visible but locked until the matching career level. Lessons and internal exercises track locally, and the ML path opens Model Lab. Model Lab accepts up to ten labeled images (20 MB total) and sequentially runs Hugging Face image classification or object detection. It displays predictions and per-image round-trip time; classification reports exact-normalized top-1 accuracy and per-class precision/recall for the selected samples. The token and images are held in browser memory and sent to Hugging Face, not persisted by this app.
- Implemented preflight: before image bytes are sent, Model Lab requests the Hugging Face model's `inferenceProviderMapping`, filters for live providers whose task matches the selected image task, displays the repository pipeline tag and declared license, and stops if the mapping is present but no live provider supports that task. If Hub metadata or the provider mapping is unavailable, the UI warns and lets the learner proceed; this is an educational manual trial, not verified provider compatibility.
- Still needed: expand playlist coverage and record resource authors and review dates; add a confusion matrix; benchmark on target hardware; and gate any robot use behind safety tests. Evaluation JSON export records task, model ID, pre/post Hub commit SHA and declared license when available, sample labels, predictions, latency, metrics, provider preflight, and limitations while excluding tokens and image bytes. The Inference API request uses a model ID, so the observed repository SHAs do not prove which revision the hosted provider served; the report explicitly marks inference as unpinned. Detection boxes are not scored against ground truth. Never turn a hosted prediction into a live actuator command.
- Use synthetic or consented datasets first. Never connect an unreviewed model directly to real hardware or present a sample benchmark as field performance.

**Gate:** every featured playlist includes at least one playable exercise; every model experiment is reproducible from a saved model/version, settings, and input sample.

### 5. Economy and ethical monetization

- Keep Farm Coins as an earned in-game currency for crops, contracts, and missions. Keep paid transactions, if ever added, distinct from earned coins.
- Add optional, opt-in rewarded ads for one clearly named hint/solution per completed ad, only after the ad network confirms the reward. The player can always skip and solve it unaided.
- On the website, ordinary AdSense placements must be clearly separate from play controls; do not reward ordinary AdSense views or clicks. Rewarded web inventory can use Google Ad Manager or AdSense H5 Games Ads. Google's H5 Games Ad Placement API supports opt-in rewarded placements and can route them to AdMob when the game is hosted in a supported Android WebView. The Android game host in `webview_android/` uses native AdMob and UMP. The separate robotics app does not serve game ads. Keep all rewarded hints non-economic.
- The web hint adapter supports `VITE_REWARDED_AD_PROVIDER=gam` with `VITE_GAM_REWARDED_AD_UNIT_PATH`, or `VITE_REWARDED_AD_PROVIDER=h5-games` with `VITE_H5_GAMES_AD_CLIENT` and optional `VITE_H5_GAMES_ADMOB_REWARDED_SLOT`. `VITE_H5_GAMES_TEST_MODE=true` enables Google's test placement mode. Ads remain disabled by default because no publisher IDs are included. The app unlocks one Learn hint or one current career-objective solution only after the provider confirms completion (`rewardedSlotGranted` for GAM or `adViewed` for H5 Games); cancellation or no-fill grants nothing, and goals remain solvable without ads. Production still needs approved account/domain setup, a certified consent flow for supported regions, no-fill and device review, and server-side verification before valuable rewards. The H5 Games API is used for the opt-in reward placement. A separate optional AdSense display unit is available on the learning page. Both ad paths require a completed Google TCF consent signal before loading scripts. Publisher CMP setup and live fill remain unverified. See [the release checklist](docs/VERIFIED_FIELD_AND_ADS_RELEASE.md).
- Never place an ad over active driving/building, require ads to access core learning, or grant a reward on ad start/close without the earned-reward callback.
- Track ad opt-in, completion, cancellation, and reward delivery without collecting unnecessary personal data. Provide consent and privacy disclosures required for the release regions.
- Build income projections only after real traffic, retention, fill, and eCPM measurements; ad revenue is not guaranteed. Consider optional cosmetic/supporter items later, without pay-to-win or paywalled education.

**Gate:** ad failure or no-fill never blocks play; each earned reward is granted once; policy review is completed for the chosen ad product and each distribution platform.

### 6. Production hardening and launch

- **Current security finding:** career profile and coin ledger writes are denied by Firestore client rules, and the app neither uploads wallet snapshots nor reads/merges legacy wallet profiles. The rules still allow owners to read their own cloud records. Local career saves continue to work; cloud sync is explicitly design-only. The callable economy API is integrated behind a disabled feature flag, but rules and functions are not deployed or emulator-verified.
- Build a callable economy API that accepts named commands (`buy part`, `buy supplies`, `sell one crop crate`, `settle month`, `unlock stage`, `complete career level`, `complete replay-verified mission`) instead of client snapshots. The server owns prices, tax/bill calculations, eligibility, balance changes, idempotency keys, and ledger entries inside Firestore transactions.
- Backend slice now exists under `functions/`: authenticated callable bootstrap plus transactional purchases, crop sales, country selection, stage/level progression, monthly settlement, and region establishment. It requires the project's named Firestore database ID through `FIRESTORE_DATABASE_ID` and rejects legacy profiles instead of treating their client-written balance as trusted. The typed web API and gameplay store route supported economy actions through named server commands when `VITE_SERVER_ECONOMY_ENABLED=true` and a verified account has a server career. New cloud careers initialize only from a pristine local save; existing progressed saves remain local pending migration. Wallet commands serialize in the client, persist action IDs across uncertain responses, and return ledger receipts (including contract rewards) so retries do not double-apply actions. The callable refuses client-reported field work. Verified Field provides separate server-issued harvest and wildlife patrol sessions. The server replays the shared field engine from bounded input traces and credits the derived results transactionally. Farm World remains local practice when cloud mode is active. Firestore client writes are denied in the rules file, but the rules are not deployed. Local Firestore emulator checks passed. Cloud deployment remains outstanding.
- `firebase.json`, `.firebaserc`, `functions/.env.example`, and the web `.env.example` identify the configured Firebase project/database and keep server economy disabled by default. Deploy only after emulator/security review and legacy-save migration behavior have been verified.
- **MechaCore first slice:** `mechacore/` now contains a dependency-free Rust fixed-step differential-drive kernel, quantized input replay, parameter validation, a 64-bit state hash, and a small C ABI plus one shared JavaScript WebAssembly adapter for browser and Node. It compiles natively and to optimized WebAssembly; the build script copies one generated artifact to the web and Functions packages, and the Functions predeploy hook regenerates it. Robot Studio's deployed snap-grid rover and Verified Field use MechaCore v3. Cloud Functions replay Verified Field with the same WASM artifact. The field engine handles contacts, weeds and mission outcomes separately. Other local field modes retain their existing motion model. See [MechaCore implementation](docs/features/mechacore/implementation.md) and [MechaCore testing](docs/features/mechacore/testing.md).
- **Build, dependency, and load checks:** the root package declares TypeScript and exposes `typecheck`, `test`, and `check:release` scripts. Production builds typecheck before compiling MechaCore and bundling. The checked toolchain uses Vite 7.3.8, Vitest 5.1.2, vite-plugin-pwa 1.1.0, and Workbox 7.4.x; overrides select patched `glob` and `minimatch` releases. Root builds require Node.js `^20.19.0 || >=22.12.0`. `npm run check:release` passed after the Firebase split, including `npm audit` with zero reported vulnerabilities. Career and market modals load on demand; Firestore design sync now loads only in the signed-in cloud path. The built HTML has one initial JavaScript entry of 412.7 kB (128.3 kB gzip) and no modulepreload links. NavigationWorkbench (507.4 kB), Three.js (583.0 kB), and the deferred Firebase Firestore chunk (591.3 kB) remain above Vite's 500 kB warning threshold. A local production-preview smoke check returned HTTP 200 for the page, entry script, and 67.3 kB MechaCore WASM; it is not a browser or device performance trace.
- **Verified Field protocol:** the browser and Functions use the same fixed-step TypeScript field engine and MechaCore v3 WASM motion runtime. Chromium parity checks passed for harvest and patrol fixtures. The Functions bundle is generated by `npm run verified-field:build`. A server-issued session fixes the seed, mission kind, version, start and expiry. The client submits run-length encoded drive and tool inputs at 50 ms per tick. The server validates inputs, a 6,000-tick ceiling, elapsed time, ownership, active session and expiry, then replays the field. Harvest sessions award cleared weeds and one tomato crate only when the crop protection threshold is met. Patrol sessions require two nearby sustained wildlife alerts. A transaction records the result and ledger receipt once. One active session per account and a daily limit of 24 completed sessions bound rewards. App Check and verified email are required for callable economy and mission endpoints.
- **Verification gates:** source and bundled replay tests compare state digests. `npm run test:field-emulator` exercises authenticated handler logic against an isolated demo Firestore emulator, including concurrent duplicate submissions, sale, patrol, expiry and denied unauthenticated writes. Set `FIRESTORE_EMULATOR_JAR` if the cached JAR is elsewhere. This direct handler test bypasses the callable transport, so deployed App Check and authentication still need a staging test. Browser/device parity and adversarial load testing remain open.
- Deploy the deny-write rules and callable functions before setting `VITE_SERVER_ECONOMY_ENABLED=true`. Keep owner reads and require verified authentication and App Check. Configure `VITE_FIREBASE_APPCHECK_SITE_KEY` for the registered web app before enabling cloud play. Validate real callable transport in staging before launch.
- Migrate existing profiles explicitly. The current remote balances and progression may already be client-edited; preserve a local export, mark old cloud data legacy/unverified, and do not silently promote it into a trusted wallet. Decide how to import/reset legacy accounts before launch.
- Add crash/error reporting, privacy-conscious analytics, abuse/rate limits, backups, account deletion/export, and documented support contact.
- Review licenses and attribution for every model, asset, dataset, learning link, and dependency.
- Create a device/browser matrix, performance budget, accessibility checklist, security review, and release rollback procedure.
- Run player testing for onboarding, level pacing, controls, learning outcomes, and ad opt-in before broad launch.

**Gate:** release candidate meets declared device support, save migration, privacy, security, ad-policy, and rollback criteria; known limitations are documented.

## Progression contract

There are ten sequential career levels grouped into five farm-size stages. A level must have explicit objectives, a visible reward/unlock, a learning outcome, and a recovery route. Land stages and parts unlock in order. Avoid time gates that require waiting or spending; use skill goals and completed farm work. Keep the opening levels short, then add depth as tool complexity grows. Level data now comes from a shared JSON catalog consumed by both the browser and callable backend. A full-width, responsive current-goal strip stays visible below the farm HUD and opens the career panel; it shows the first unfinished milestone and its progress. The career modal lists every objective and the next incomplete step; advancement stays disabled until all objectives pass and guards against duplicate submissions. Programming milestones count unique, exact port/type-compatible graph edges and require a connected sensor-to-actuator route. Both local and cloud validators consume the same port schema.

## Platform decision

Ship and validate the current browser game first. Revisit a native engine only if measured browser performance, offline requirements, or store distribution make the web client inadequate. If that gate is reached, compare the real prototype against Godot and Unity using the same rover builder, physics scene, touch controls, ad SDK path, export size, and target devices before committing to a rewrite. Keep Unreal out of the initial scope unless high-end visuals or a specific Unreal platform requirement becomes decisive.

## Current status

**Responsive and gameplay reliability pass:** At a 390 × 844 browser viewport, desktop navigation collapsed without a visible mobile route to other labs, and the field scene used almost a full viewport below the career and environment bars, pushing its dock below the screen. The shell now uses a mobile section selector and viewport-constrained flex layout; the field control dock scrolls within its available height. The same pass removed a direct UI action that created crops and coins without field work; the field HUD points to the market only when harvested inventory exists. Browser testing also exposed extreme rover speed/power after a fleet-to-field position jump. The bridge now caps finite external speed at 3 m/s and ignores invalid readings; regression tests cover large jumps and invalid telemetry. Recheck 320 px, landscape, tablet and real touch behavior, and test the motion guard with the live simulator before release.

Implemented prototype foundations: shared ten-level progression data and typed robot-graph port schemas, farm-stage gates, crop inventory and sales, Farm Coin purchases, regional game-economy profiles, expenses/arrears, snap-grid builder, Robot Studio, fixed-step differential-drive bot motion, custom programmed laser treatment of weeds in a local field, external report exchange, topic lessons, and three guided learning playlists linked to in-app experiments. Playlist paths unlock sequentially at Career Levels 1–3. The field HUD requires actual weed clearing and crop protection before a plot can be harvested. A plot can be claimed once per field reset. Manual players can harvest from the HUD and autonomous missions attempt harvest at route completion. Harvest adds one crate without direct coin payment, and the market pays for the sale. The local harvest threshold is a game design assumption of 50% of weeds cleared and 80% of crops undamaged. Scripted autonomous pass tests cover three seeds and verify the harvest is eligible and cannot be claimed twice. The bypass controller turns before advancing and uses obstacle radius plus clearance for its lateral path. Cloud rewards use the separate Verified Field replay path when enabled. The responsive shell now uses a labeled section selector on phone widths, and the field control dock scrolls within a bounded mobile height. The first visual pass exposed remaining onboarding clutter and the layout has not yet been checked at additional phone sizes or touch devices. When cash is below the estimated monthly bill or arrears exist, the market explains crop-sale and field-work recovery options and warns against premature expansion; it does not provide free currency. Level advancement now presents objective-by-objective progress, prevents duplicate requests, and requires a valid sensor-to-actuator program; local and cloud validation use the same port schema. The current objective remains visible on the farm HUD, and the career panel offers one optional rewarded-ad solution for that objective. Bot physics remains uncalibrated and is not a validated rigid-body solver or digital twin. Model Lab runs Hugging Face classification or detection on labeled batches of up to ten images; a Hub preflight checks live provider/task mappings before image upload when mapping metadata is available. Credentials and images stay in component memory and are sent to Hugging Face, not persisted by the app. Field driving supports keyboard, touch, and standard-mapped browser gamepads; manual device verification remains open. Career changes remain local by default. Firebase Auth remains in the initial shell, while Firestore design sync is loaded only after a verified account enters cloud sync. With the feature flag enabled, verified accounts with a pristine save or a matching cloud checkpoint use transactional backend commands. Unrelated progressed local saves remain pending migration. Verified Field supports replayed harvest and patrol missions; unverified Farm World reports are rejected. Firestore rules are not deployed, so server mode must remain disabled. The rewarded-hint adapter supports Google Ad Manager or AdSense H5 Games. H5 Games can use an AdMob rewarded slot in a supported Android WebView; the separate native Android app is not that wrapper. The game pauses its field loop and stops motor audio during an active rewarded ad. Ad accounts and consent are unconfigured, so live fill is untested; hints remain non-economic and unlock only after provider completion callbacks. `npm run check:release` passes: TypeScript check, 33 gameplay/model and consent tests, 4 native MechaCore tests, 3 WASM checks, Functions syntax, and npm audit (zero advisories). Production build passes under Vite 7 but still warns about chunks above 500 kB. Still required for production: production security review and deployment of rules/functions, staging callable and App Check verification, broader browser replay testing and legacy-save migration, observed career pacing, gamepad menu navigation/remapping and manual device testing, touch camera verification, calibrated physics and benchmarking, model licensing/revision and field-dataset evaluation, learning-resource author/review records, approved ad account setup and policy review, privacy/release operations, bundle reduction, and player validation. No deployment, live ad account, credentials, or real-world physics validation is included.

## Career and revenue verification update

Verified Field protocol 5 binds the selected crop, plot and country to each server-issued session. The plot map unlocks 1, 2, 4, 8 and 12 plots across the five farm stages. Eight crops unlock by stage. Estimated soil coefficients affect the shared MechaCore traction and rolling resistance. The country also controls game market prices and monthly expenses.

The full career emulator journey uses real field traces, crop sales, equipment purchases, land deeds, editor-generated graph validation and month settlement. Run `npm run test:career-journey` to verify all ten levels. The harness advances emulator quota dates and session timestamps to avoid waiting days. Browser parity is checked separately with `npm run test:field-browser-parity`.

The local publisher-report tool is documented in [Revenue operations](docs/REVENUE_OPERATIONS.md). Live ad approval, actual revenue, production deployment, measured player pacing and hardware calibration remain open release gates.

## Studio field verification update

Protocol 5 binds a server-validated Studio design and graph to each optional custom field session. Manual, assisted and autonomous controls share the same simulation and server replay. The Verified Field Harvest template adds simulated route following and vision-triggered treatment. Automated tests cover complete custom harvests, design edits after session start, invalid parts and inputs, and browser/server replay parity. The field model uses estimated physical parameters and idealized sensor signals. Real hardware calibration and device testing remain release gates.

## Launch privacy and deployment checks

The app includes a privacy notice and consent settings entry point. The production preflight checks the Firebase project and named database configuration, public App Check settings, consent provider, contact address and ad placement IDs. It also checks the publisher record in `public/ads.txt`. The named database rules are exercised in the emulator, and Chromium tests the privacy dialog and simulated consent changes.

Before publishing, configure the real CMP and regional decisions, review the notice with the operator, obtain publisher approval and verify live ad delivery and withdrawal in staging. Run `npm run release:preflight`, `npm run test:named-rules` and `npm run test:privacy-browser`. See [Revenue operations](docs/REVENUE_OPERATIONS.md) for the configuration and remaining release gates.

## Learning progression update

Learning playlists now unlock step by step using local knowledge checks, with explanations, retries and links to the related labs. The resource library provides searchable, credited courses, videos, documents, exercises and tools. Career level gates still apply. Local learning records do not authorize cloud rewards. See [Learning paths](docs/LEARNING_PATHS.md) for verification and maintenance.

## Privacy operations update

The privacy dialog now offers a recently reauthenticated, paginated cloud-data export. Operator-managed erasure locks the account, disables authentication, revokes refresh tokens and requires a waiting period before recursive Firestore deletion and Auth deletion. The workflow supports retry after a partial failure. See [Privacy operations](docs/PRIVACY_OPERATIONS.md) for scope, commands and staging requirements. The emulator uses a simulated Auth service, so live IAM and identity verification remain release gates.

## Hardware trace validation update

The Engineering & Model Lab can replay measured CSV controls through MechaCore and report position, heading, velocity, yaw-rate and battery errors. Reports include the runtime version, parameters, trace and source label. A synthetic example is provided for checking the workflow. Physical calibration and independent hardware validation remain outstanding. See [Hardware trace comparison](docs/HARDWARE_TRACE_VALIDATION.md).

## Robot build preparation update

The Snap-Grid Builder now includes a live mission-specific preparation checklist, links to the part catalog and block highlighting. The editor limits new placements to 64 blocks. Cloud validation remains authoritative for verified missions. See [Robot build preparation](docs/ROBOT_BUILD_PREPARATION.md).

## Field control accessibility update

Verified Field supports saved keyboard bindings, a configurable standard-controller tool button and deadzone, focus-loss pausing and explicit cloud-session cancellation. See [Field controls](docs/FIELD_CONTROLS.md). Physical controller and touch-device verification remain open.

## Vision evaluation update

Weed Vision now opens the shared hosted model evaluation workflow instead of displaying generated benchmark scores. Detection evaluation supports labeled boxes, IoU-based sample scoring, downloadable reports and comparisons on the same selected data. See [Vision model evaluation](docs/MODEL_EVALUATION.md). Chromium verification uses a simulated provider. Live hosted inference and field validation remain release gates.

## Rigid assembly simulation update

Engineering Lab now includes a Rust/Rapier rigid-body experiment for the active saved design, with browser-worker execution, inferred joints, adjustable slope and friction, motor and impulse inputs, playback and JSON export. The game and Verified Field retain their existing differential-drive replay. See [Rigid assembly lab](docs/RIGID_ASSEMBLY_LAB.md) for assumptions, tests and calibration requirements. The new lab does not establish physical hardware validity.

## Android monetization update

A standalone Android web host now integrates native AdMob rewarded hints and UMP privacy settings through an origin-restricted message bridge. Debug builds use test IDs. Release builds require publisher configuration and explicit audience flags. See [Android host setup](webview_android/README.md). The Android build and local callback tests do not establish live fill, publisher approval or payout. Physical-device and staging checks remain open.

## Cloud career migration update

Progressed local careers now offer a reviewed archive-and-switch flow to the verified server career. Local balances are never accepted as server rewards. Conflicting robot designs are preserved where editor capacity permits. See [Cloud career migration](docs/CLOUD_CAREER_MIGRATION.md) for limitations and staging checks. Legacy server schema conversion and live staging verification remain open.

## Applied career workshops

Ten sequential workshops now connect career levels to water budgeting, drivetrain force, sensor thresholds, route clearance, proportional control, battery energy, irrigation cost, stopping distance, model metrics and expansion economics. The career bar links directly to the workshops. Each has a calculated result and a related lab link. Workshop mastery is local and does not grant server rewards. The simplified examples require independent hardware calibration for real-world use.

## Model observation replay

A tested object-detection result can be mapped to a local simulated camera observation and evaluated through the active Robot Studio design. The learner selects the image and target label. Other sensor inputs use neutral examples. This is a recorded replay with no physical hardware or continuous inference connection. See [Model evaluation](docs/MODEL_EVALUATION.md).

## Optional product measurement

A separate opt-in now enables first-party session, hint outcome and career-level counters. The App Check-protected callable validates events, deduplicates within a tab session and writes sharded daily totals. An operator report reads these totals with explicit project and database settings. This is disabled by default. Configure retention and review consent, abuse controls and live transport before enabling it. Publisher reports remain the source of truth for revenue. See [Revenue operations](docs/REVENUE_OPERATIONS.md).

## Crop care and harvest verification

Planting consumes seeds and simulated watering consumes water. Harvests require a mature batch. The cloud verifies the same batch at mission completion. See [Crop care and harvests](docs/CROP_GROWTH.md) for model limits and release checks.

## Career learning checks

Each level transition requires a retryable knowledge check. Deploy the web client and Functions together and verify the full emulator career journey. See [Career knowledge checks](docs/CAREER_KNOWLEDGE_CHECKS.md).
