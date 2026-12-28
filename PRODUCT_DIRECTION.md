# AgriFarma: Build, Program, Farm

AgriFarma is a sequential farming career game with an engineering workshop. Players begin with a tiny plot and advance through ten career levels while expanding across five farm stages. The core loop is:

**Earn Farm Coins in the field → buy components and land → assemble a rover → program installed hardware → test and deploy → improve production and expand.**

## Included in this project

- **Farm World:** Ten sequential career levels over five expanding farm stages, regional environments, crop/weed missions, contracts, progression gates, and a Farm Coin wallet/ledger. Harvested crops enter per-crop inventory before they can be sold. Country presets tune simulated Farm Coin market prices and monthly labor, water, energy, land, tax, and maintenance bills; these are game-balance values, not real tax advice.
- **Engineering Lab:** Three.js snap-grid builder inspired by modular construction games, for frames, axles, wheels/tracks, power, OpenCV, LiDAR, surveillance, and farm tools. The design report estimates mass, balance, torque, power, runtime, connectivity, and environmental effects. Components unlock by farm stage and can be bought with Farm Coins.
- **Robot Studio:** Typed visual node graph for installed sensors, logic, and actuators. Graph execution is deterministic and does not use arbitrary code evaluation. Missing hardware blocks the affected nodes/actions. Designs can be saved, duplicated, tested, and deployed to Farm World.
- **Engineering boundary:** Circuit work can be exported for external verification. The app can associate an imported MechaCAD report with a matching design revision; local estimates and report exchange are not MechaSim, MechaLAB, ROS 2, or Gazebo execution. Robot Studio and Verified Field use the Rust/WebAssembly MechaCore drive model. The [rigid assembly lab](docs/RIGID_ASSEMBLY_LAB.md) provides a separate sandbox for mechanical experiments.
- **Existing engineering tools:** Model Lab, ROS/URDF tools, navigation, fleet control, and the PWA installation/cloud-sync UI are included in the source.

## Runtime architecture in this codebase

The web client uses TypeScript and Three.js. The shared MechaCore drive model runs at fixed simulation steps, with field replay in the cloud for verified work. The model uses estimated parameters. No live MechaCAD or MechaLab connection has been verified.

Farm Coin progression saves locally by default. An opt-in server mode routes transactions through Firebase callable Functions. [Cloud career migration](docs/CLOUD_CAREER_MIGRATION.md) lets players archive an existing local career before switching. The server checks rewards independently.

## Release preparation

Follow the [launch checklist](docs/LAUNCH_HANDOFF.md) for publisher setup, the optional one-ad hint flow and tests that run without a new build. The game host in [webview_android](webview_android/README.md) handles native AdMob requests.

See [PROGRESSION_AND_ECONOMY.md](PROGRESSION_AND_ECONOMY.md) for the career and Farm Coin rules, and [ENGINEERING_INTEGRATION_STATUS.md](ENGINEERING_INTEGRATION_STATUS.md) for the current simulation and verification boundary.

## Run locally

Install the locked dependencies with npm, then start the Vite development server:

```sh
npm ci
npm run dev
```

Copy `.env.example` to `.env.local`. Keep `VITE_SERVER_ECONOMY_ENABLED=false` for local-only play. Enable it only after deploying and verifying the project's Firestore rules and Cloud Functions; the app will then use server economy only when a verified account has a trusted server career. Existing progressed local saves remain local. Configure Firebase project settings and function parameters for the target deployment before enabling cloud features.
