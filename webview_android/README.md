# AgriFarma Android web host

This standalone Android project opens the deployed browser game and provides an AdMob rewarded hint through an origin-restricted WebView message listener. The existing `app/` robotics application is a separate project.

## Debug build

Install JDK 17 or newer, Android SDK platform 36 and build tools 36.0.0. Set `ANDROID_HOME` to the SDK directory. From the repository root run

```bash
./webview_android/gradlew -p webview_android :app:assembleDebug :app:testDebugUnitTest :app:lintDebug \
  -PagriWebUrl=https://YOUR-GAME-HOST/
```

Replace the URL with a deployed HTTPS origin. With no URL, the debug app displays a configuration message. Debug builds use Google's test app and rewarded unit IDs and conservative age flags. Use test ads while developing. The native privacy button opens UMP privacy options when required. The web game's rewarded-hint buttons automatically use the native bridge when supported.

## Release configuration

Register the app and rewarded ad unit in your AdMob account and configure the relevant UMP messages. Review the actual audience and applicable policies before choosing the two age flags. Supply all values to the release build

```bash
./webview_android/gradlew -p webview_android :app:bundleRelease \
  -PagriWebUrl=https://YOUR-GAME-HOST/ \
  -PagriApplicationId=YOUR.ANDROID.PACKAGE \
  -PagriAdMobAppId=YOUR_ADMOB_APP_ID \
  -PagriRewardedUnitId=YOUR_REWARDED_UNIT_ID \
  -PagriUnderAge=true -PagriChildDirected=true
```

The release task rejects missing IDs, Google test IDs, mismatched publisher IDs, non-HTTPS URLs and unspecified age flags. The example age values are placeholders for an audience decision. Configure release signing securely outside the source tree before distribution. Publish the correct app-ads.txt authorization for the app's store listing and review Play Console disclosures and privacy requirements.

## Behavior and limits

Only the configured HTTPS origin's main frame may request actions. External user-initiated HTTPS links open in the browser. The bridge accepts only a reward request or a privacy request. A reward is returned after both the SDK's earned callback and full-screen dismissal. Failed loads, early dismissal and timeouts do not grant a hint. This is a local learning aid and never grants coins or cloud progression.

Web AdSense display units are suppressed inside the Android host. Desktop and mobile browsers retain their separately configured web ad integrations. If the installed WebView lacks the message-listener feature, native rewarded hints are unavailable. Test gameplay, consent, withdrawal, no-fill, completed and dismissed ads on physical devices with test ads, then verify approved live inventory in staging. Browser sign-in providers may require a separate supported native authentication integration.

Official references include [AdMob rewarded ads](https://developers.google.com/admob/android/rewarded), [UMP setup](https://developers.google.com/admob/android/privacy) and [Android WebView messaging](https://developer.android.com/reference/androidx/webkit/WebViewCompat).

## Privacy lifecycle verification

The host blocks rewarded requests while privacy options are open. Closing the form refreshes the consent decision and can initialize ads if permission was newly granted. The web privacy action waits for the form result. SDK initialization is requested only once per activity.

The debug unit tests cover initial consent, withdrawal, regrant and duplicate initialization. Run the debug build and tests using the command above. Physical-device testing with the configured UMP messages remains necessary before release.
