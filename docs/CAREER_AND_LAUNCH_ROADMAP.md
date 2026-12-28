# Career and launch roadmap

## Player experience

The career has ten sequential levels across five land stages. Players work,
harvest, sell produce, pay farm expenses, purchase equipment and demonstrate
skills. Land deeds become available after the preceding career milestone.
The next level also requires a short knowledge check. Farm Coins have no
cash value and cannot bypass objectives.

Land costs, work requirements, bonuses and prerequisite levels are shared by
the client and server through `functions/farmStages.json`. Career objectives
come from `functions/careerLevels.json`. Run the ladder integrity test and
the emulator career journey after changing either catalog.

The career panel links the next objective to land expansion, the field, the
market or Robot Studio. These navigation buttons are free to use. The browser
hint checks also exercise field, market and studio navigation.

## Implementation and acceptance

| Milestone | Implementation | Acceptance |
| --- | --- | --- |
| First session | Guide players from Crop Planner to field work and Market & Contracts. Show the next goal and progress. | A new player can plant, harvest and sell using touch or keyboard. |
| Career | Use the shared level catalog and stage-gated parts. Show completed, next and locked levels. | Traverse levels 1–10 in order; reject skipped levels, missing parts and incorrect checks. Verify reload and cloud synchronization. |
| Engineering | Teach sensors, actuators and control connections through Robot Studio. | Validate the active design's sensor-to-actuator path before advancement. |
| Revenue | Offer optional rewarded hints and a separate learning-page display placement when approved. | One completed rewarded placement unlocks one selected hint. Dismissal, no-fill and declined consent grant nothing. Ordinary play remains available. |
| Launch | Configure the public HTTPS domain, verified publisher products, consent, support and server economy. | Pass release preflight, staging rules and career tests, device checks and publisher review. |
| Discovery | Publish clear game descriptions, screenshots and playable learning guides. | Verify search indexing after publishing and measure first-session completion with consent. |

## Revenue operations

Android uses the configured AdMob rewarded unit. Web rewarded inventory requires
approved Google Ad Manager or H5 Games access. AdSense display inventory
requires site approval and a display slot. The publisher record in
`public/app-ads.txt` must also be served on the developer website listed in
the app store. Verify the published file and account status before launch.

Track estimated earnings, finalized payouts, hosting and support costs in
separate records. Use the local revenue report and forecast tools described in
[Revenue operations](REVENUE_OPERATIONS.md). Begin with opt-in placements.
Evaluate learning completion and retention alongside revenue. Avoid forced ads
or incentives to click advertisements.

## Release gates still requiring external verification

1. Owner confirms the final domain, audience, privacy contact and publisher
   approvals. Configure the actual consent provider and audience settings.
2. Deploy the web client, Functions and matching database rules to staging.
   Run the cloud career journey, test authorization and inspect costs.
3. Test the rewarded flow with provider test ads on web and a physical Android
   device. Check consent withdrawal, no-fill, interruption and persistence.
4. Measure loading time, memory and touch responsiveness on a low-end phone.
   Review privacy disclosures and support procedures for the intended markets.
5. Publish only after the owner approves the release. Check provider serving
   status and finalized reports after launch.

See [Launch handoff](LAUNCH_HANDOFF.md) for configuration and commands.

## Web hosting preparation

The Firebase configuration now points Hosting at `dist` and routes app
requests to the entry page. The hosting predeploy check verifies the built
entry point, service worker, core physics asset and publisher records.
Build and inspect locally before any deployment.

```sh
npm run build
node scripts/check-hosting-artifact.mjs dist
npm run test:hosted-web
npm run release:preflight
```

For the guarded release workflow, run `npm run release:web`. It runs the
production configuration preflight, builds the web app, then checks the
resulting `dist` directory. It stops on a failed check and never deploys.
The command uses a 1152 MB Node heap limit unless `NODE_OPTIONS` is already
set. The regular build also runs the project's physics asset preparation.

The hosting artifact check also accepts an alternate output directory for
staging verification. The owner must confirm the intended Firebase project,
domain and release settings before deploying. No hosting deployment is
performed by these checks.

The hosted-web smoke test runs Chromium against the built files on localhost.
It checks guide navigation, publisher files, service worker activation and
offline access to the home page and core physics asset. WebGL is disabled in
this low-memory test. Test 3D rendering separately on target devices.

For a local software-WebGL startup check, run
`AGRIFARMA_TEST_WEBGL=true npm run test:hosted-web`. This verifies a live
WebGL2 canvas and manual driving speed in Chromium. It does not establish frame rate or memory usage on
physical devices. The smoke test also checks that the privacy page has no
scripts and is available offline.

## Local verification

The Firestore emulator career journey completed levels 2–10 and all five land
stages using 90 verified missions. The named-database rules test rejected
anonymous, cross-user and direct client career writes. Chromium checks passed
for simulated GAM, H5 and Android reward responses, and mobile field practice
passed its multitouch and persistence checks.

These checks use local emulation and simulated ad providers. They do not
establish live ad delivery, device performance or production deployment.

The full local Vitest suite passed 146 tests. A production Vite build passed
with a 1152 MB Node heap limit. The 768 MB build attempt exhausted its heap
during chunk rendering. The service worker precaches the core app and fetches
the optional rigid-body lab and reference images on demand. A first visit to
those optional resources requires a connection. Check offline behavior and
memory on target phones before release.
