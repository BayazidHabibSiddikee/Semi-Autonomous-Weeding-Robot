# AgriFarma launch checklist

The launch target is a free browser game and an Android web host. Each optional rewarded placement unlocks one selected lesson hint or one career objective hint. Players can keep playing without ads. A regular display ad never grants a hint. The reward has no coin value and cannot skip a level.

## What the publisher supplies

Share public identifiers and status only. Keep passwords, recovery codes, payment information, service account keys and signing keys private.

| Where | Information needed | How AgriFarma uses it |
| --- | --- | --- |
| Website | Final HTTPS game URL, approved domain and privacy contact | The app loads that origin. The owner publishes privacy and support information. |
| AdSense | Publisher ID in the form `ca-pub-…`, site approval status and the exact [ads.txt](https://support.google.com/adsense/answer/12171612?hl=en) record | Configure `VITE_ADSENSE_CLIENT` and serve the record from the website root. The optional learning-page display slot uses `VITE_ADSENSE_LEARNING_SLOT`. Leave it blank to omit display ads. |
| Web rewarded inventory | Confirmation of [AdSense H5 Games Ads access](https://support.google.com/adsense/answer/1705831?hl=en) or a [Google Ad Manager rewarded unit](https://developers.google.com/publisher-tag/samples/display-rewarded-ad) path | For H5 use `VITE_REWARDED_AD_PROVIDER=h5-games` and set `VITE_H5_GAMES_AD_CLIENT` to the same publisher ID. For GAM use `gam` and `VITE_GAM_REWARDED_AD_UNIT_PATH`. Choose one. |
| Android | Final Play package name, [AdMob app ID and rewarded unit ID](https://support.google.com/admob/answer/7356431?hl=en), developer website and [app-ads.txt](https://support.google.com/admob/answer/9363762?hl=en) record | The app ID contains a tilde. The rewarded unit ID contains a slash. Set the unit reward to one hint. Confirm [verification and readiness](https://support.google.com/admob/answer/14538460?hl=en) in AdMob. |
| Privacy | Intended audience and countries, web consent provider, Android UMP message status, monitored contact address | Review child-directed and under-age settings. Test allowing, declining, and withdrawing consent. Do not infer age treatment from the game's educational theme. |
| Cloud career | Confirm Firebase project, named Firestore database and public App Check site key | Verify rules and callable Functions in staging before enabling the server economy. |

An approved AdSense account alone does not establish H5 Games access. Google offers that product by application. A regular display slot cannot substitute for rewarded inventory. The Android host uses its native AdMob bridge and does not need an additional H5 WebView ad slot.

### Current public configuration

- AdSense publisher: `ca-pub-8111347450226500`. Site approval and H5 Games access still need confirmation.
- Android app: `ca-app-pub-8111347450226500~2389387706`.
- Android rewarded unit: `ca-app-pub-8111347450226500/1567260628`. Confirm the unit reward is 1 hint and the app and unit are ready in AdMob.
- Web rewards are not enabled by the publisher ID alone. Apply for [H5 Games Ads](https://developers.google.com/ad-placement/docs/signup), or provide a Google Ad Manager rewarded ad unit path. Configure the matching provider and published consent flow before release.
- Confirm the final website URL, developer website for `app-ads.txt`, Play package name, audience settings and published Android UMP message.

## Checks that do not build the app

Run from the project root, one command at a time. These checks use existing dependencies. Browser checks use a temporary local development server with a fresh Chromium profile. The hint test substitutes provider responses and never requests paid inventory.

```sh
npm run test:hints
npm run test:hints-browser
npm run test:field-practice-browser
npm run test:release-preflight
npm run release:preflight -- --env-file /path/to/web-production.env
npm run release:android-ads -- --properties /path/to/android-public.properties --app-ads /path/to/app-ads.txt
```

For the web preflight, start with the project `.env.example` and add `AGRIFARMA_RELEASE_PROJECT_ID`. Set `FIRESTORE_DATABASE_ID` in the Functions environment. Keep the real web publisher record in `public/ads.txt`. The local Android check accepts the following public properties or their corresponding `ORG_GRADLE_PROJECT_` environment variables. It reads simple key=value lines. Use the same values for the eventual release.

```properties
agriApplicationId=
agriWebUrl=
agriAdMobAppId=
agriRewardedUnitId=
agriUnderAge=
agriChildDirected=
```

These checks validate local consistency. They cannot confirm account status or real ad delivery. Use the developer website in the store listing for app-ads.txt, which may differ from the game domain.

## Acceptance before public release

1. On the approved staging website and a physical Android device with a test-enabled host, use test ads and a fresh profile. Record the starting objective, coins and career level. Verify the offer shows the reward before the player opts in.
2. Decline, dismiss early and test no-fill separately. Each must leave the objective locked and the game playable. Declining advertising consent must still allow ordinary play.
3. Complete one test ad. Confirm exactly one chosen hint appears, persists after reload and remains available without watching again. Check the next objective is locked. Coins and level must remain unchanged. Repeat for a lesson and a career objective.
4. Test interruptions, backgrounding, reload, and consent withdrawal. Validate the Android bridge on device with [Google test ads](https://developers.google.com/admob/android/rewarded). Confirm the website and developer domain serve the correct publisher records as text.
5. Verify cloud progression from level 1 through 10 in staging. Measure loading, input response and memory on representative low-end phones. Review the launch disclosure and support links. After publisher approval, confirm serving status and reporting without clicking live ads to test them.

## Verification boundary

Local Chromium tests cover real lesson and career components with simulated GAM, H5 and Android messages. Java unit tests cover the Android consent and reward decisions. Neither proves real-device delivery or payment. Hint ownership is stored per device. If storage is unavailable it lasts for the current page session. Reloading the entire page before the provider finishes can interrupt delivery. Account approval, live serving, device testing and production configuration remain open.
