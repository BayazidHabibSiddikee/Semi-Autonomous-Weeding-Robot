# Farm game review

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
