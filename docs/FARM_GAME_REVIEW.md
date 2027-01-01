# Farm game review

The playable web farm was checked at commit `4bf6e700858868ea337dbea16c30426be23424e0` on [GitHub Actions](https://github.com/BayazidHabibSiddikee/Semi-Autonomous-Weeding-Robot/actions/runs/53141710749). The separate [Godot checks](https://github.com/BayazidHabibSiddikee/Semi-Autonomous-Weeding-Robot/actions/runs/53141600700) passed at `53054931`; the subsequent change only affects the web manifest and browser workflow.

## Evidence

- [Desktop farm](../artifacts/farm-review/desktop-farm.png)
- [Portrait farm](../artifacts/farm-review/mobile-portrait-farm.png) and [landscape farm](../artifacts/farm-review/mobile-landscape-farm.png)
- [Fresh journey in portrait](../artifacts/farm-review/fresh-journey-mobile-portrait.png) and [landscape](../artifacts/farm-review/fresh-journey-mobile-landscape.png)
- [Tool design](../artifacts/farm-review/tool-design.png) and [tool market](../artifacts/farm-review/tool-market.png)
- [Browser measurements](../artifacts/farm-review/metrics.json) and [journey results](../artifacts/farm-review/fresh-journey-metrics.json)

The automated Chromium journey used touch events to reach level 3, drag a workshop into position, collect it after reloading, sell a custom product, build and deploy a rover, and water two plots. It also checked rover fuel and battery use, tool production and sale, and save persistence. Separate checks cover regional economy and recovery. The web build, type check, Godot career checks and Godot web pack export passed.

## Measurements and limits

The hosted Chromium portrait journey at 390 × 844 recorded 60 FPS over 60 frames, 16.8 ms p95 frame time, about 7.1 MB of used JS heap and 1.29 MB of encoded resources after the journey. Portrait and 844 × 390 landscape had no horizontal overflow. The separate desktop capture used 1440 × 1000. Touch panning sampled about 60 FPS on the hosted runner.

These are desktop Chromium emulation measurements, not measurements on an Android device. The reported Chromium process-group RSS is a sum across processes and can double-count shared memory; it is not the game's RAM use. Actual device memory, thermal behavior, and slow connections still need device testing. The browser journey exercises the lightweight farm; the Godot checks cover headless flows, web pack export and hosted display captures, not an interactive Android browser session. Simulated rover behavior is gameplay simulation, not validation of real hardware.
