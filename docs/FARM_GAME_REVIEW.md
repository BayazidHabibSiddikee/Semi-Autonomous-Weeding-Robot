# Farm game review

## Career and collection review — January 2027

The browser build at `ccb46dee3bd223a0ca355c9f419efb9c57bf45ec` passed the [hosted build, regression and browser run](https://github.com/BayazidHabibSiddikee/Semi-Autonomous-Weeding-Robot/actions/runs/53210264392). The production TypeScript/WebAssembly build passed; 172 tests in 42 files passed.

### Play evidence

- [Desktop](../artifacts/farm-review/career-2027-01/desktop-farm.png), [portrait](../artifacts/farm-review/career-2027-01/mobile-portrait-farm.png), [landscape](../artifacts/farm-review/career-2027-01/mobile-landscape-farm.png)
- [Collection card](../artifacts/farm-review/career-2027-01/building-ready.png), [refining market](../artifacts/farm-review/career-2027-01/refining-market.png)
- [Fresh career portrait](../artifacts/farm-review/career-2027-01/fresh-journey-mobile-portrait.png), [fresh career landscape](../artifacts/farm-review/career-2027-01/fresh-journey-mobile-landscape.png)
- [Tool design](../artifacts/farm-review/career-2027-01/tool-design.png), [tool sale](../artifacts/farm-review/career-2027-01/tool-market.png)
- [Viewport and input metrics](../artifacts/farm-review/career-2027-01/metrics.json), [career and accounting results](../artifacts/farm-review/career-2027-01/fresh-journey-metrics.json)

Chromium touch input completed levels 1–3, expanded land, dragged and collected a workshop, sold a custom blend, deployed a rover and watered two plots. Rover work consumed 2 fuel coins and 22 battery units. The same career upgraded the workshop to level 2, grew ingredients, queued a fresh blend, refined it and sold it. The sample batch gross rose from 76 to 99 coins for a 4-coin processing fee. A separate tool order and sale survived reload. Browser checks also covered offline reload, watering and opening the rover workspace, touch panning and pinch zoom. Unit tests cover interrupted and conflicting save writes.

The portrait journey sampled 60 FPS and 16.7 ms p95 over 60 frames, with 7.1 MB used JS heap and 1.29 MB encoded resources. The initial desktop and portrait views transferred approximately 1.17 MB and 2.31 MB respectively. Portrait and landscape panning sampled 60 FPS; none of the three viewports had horizontal overflow. These measurements come from hosted desktop Chromium emulating phone sizes. Chromium process group RSS includes browser processes and shared pages and is not the game's memory usage.

### Remaining limits

No physical Android device was connected. Phone thermal behavior, total memory, real finger ergonomics and slow networks remain unverified. Automated play does not establish whether new players find the game fun or understand it unaided; a human playtest is still needed. The browser journey covers the lightweight farm, not the optional Godot runtime. Rover results are gameplay simulations, not hardware validation. No APK or production deployment was made.

## Previous review

The playable web farm at `0347f482935273238542a641ca0216ce9d542449` passed the [hosted build and browser checks](https://github.com/BayazidHabibSiddikee/Semi-Autonomous-Weeding-Robot/actions/runs/53176359012). The full production build includes the TypeScript and WebAssembly builds. The regression suite passed 168 tests in 41 files. The separate [Godot checks and web pack export](https://github.com/BayazidHabibSiddikee/Semi-Autonomous-Weeding-Robot/actions/runs/53141600700) passed before these UI-only changes.

## Screenshots and results

- [Desktop farm](../artifacts/farm-review/desktop-farm.png)
- [Portrait farm](../artifacts/farm-review/mobile-portrait-farm.png) and [landscape farm](../artifacts/farm-review/mobile-landscape-farm.png)
- [Ready building and collection control](../artifacts/farm-review/building-ready.png)
- [Fresh journey in portrait](../artifacts/farm-review/fresh-journey-mobile-portrait.png) and [landscape](../artifacts/farm-review/fresh-journey-mobile-landscape.png)
- [Tool design](../artifacts/farm-review/tool-design.png) and [tool market](../artifacts/farm-review/tool-market.png)
- [Browser measurements](../artifacts/farm-review/metrics.json) and [journey results](../artifacts/farm-review/fresh-journey-metrics.json)

The automated Chromium touch journey reached level 3, expanded land, dragged a workshop into place, reloaded and collected it, sold a custom product, built and deployed a rover, and watered two plots. It checked fuel and battery consumption, tool production and sale, and save persistence. The collection control was verified visible without scrolling. The journey ended with 12 crop sales, 105 coins and two open plots before the tool sale.

## Measurements and limits

The hosted portrait journey at 390 × 844 sampled 60 FPS over 60 frames, 16.8 ms p95 frame time, about 7.1 MB used JavaScript heap and 1.29 MB encoded resources after the journey. Desktop at 1440 × 1000 and landscape at 844 × 390 also rendered without horizontal overflow. Touch panning sampled about 60 FPS in both mobile layouts.

These are desktop Chromium emulation measurements. The process-group RSS sums Chromium processes and may double-count shared pages; it is not the game's RAM usage. Physical phone memory, thermal behavior, slow connections and unaided human play still need device testing. The interactive browser journey covers the lightweight farm, not the optional Godot 3D runtime. Rover behavior is a gameplay simulation and does not validate real hardware.
