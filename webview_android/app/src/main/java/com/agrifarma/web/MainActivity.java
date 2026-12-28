package com.agrifarma.web;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.RequestConfiguration;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private WebView web;
    private ConsentInformation consent;
    private boolean resumed, showing, destroyed;
    private final AdReadiness adReadiness = new AdReadiness();
    private long generation;
    private Request active;
    private ValueCallback<Uri[]> fileCallback;
    private static final int PICK_IMAGE = 401;
    private static final class Request {
        final String id;
        final JavaScriptReplyProxy reply;
        final RewardDecision decision = new RewardDecision();
        Request(String id, JavaScriptReplyProxy reply) { this.id = id; this.reply = reply; }
    }

    // The deployed game requires JavaScript. Navigation and bridge origins are restricted below.
    @android.annotation.SuppressLint("SetJavaScriptEnabled")
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(245,242,232));
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(android.view.WindowInsets.Type.systemBars()
                    | android.view.WindowInsets.Type.displayCutout());
                view.setPadding(bars.left,bars.top,bars.right,bars.bottom);
            } else view.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets;
        });
        setContentView(root);
        if (BuildConfig.WEB_URL.isEmpty()) {
            TextView message = new TextView(this);
            message.setPadding(24,24,24,24);
            message.setText(R.string.configure_url);
            root.addView(message);
            return;
        }
        Button privacy = new Button(this);
        privacy.setText(R.string.privacy_button);
        privacy.setOnClickListener(v -> openPrivacy(null,null));
        root.addView(privacy);
        web = new WebView(this);
        root.addView(web, new LinearLayout.LayoutParams(-1,0,1));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true); // Required for user-selected image content URIs.
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (sameOrigin(uri)) return false;
                if (request.isForMainFrame() && request.hasGesture() && "https".equalsIgnoreCase(uri.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW,uri)); } catch (Exception ignored) {}
                }
                return true;
            }
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                generation++;
                if (active != null && !showing) finishRequest(active,"unavailable");
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("image/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
                try { startActivityForResult(pick,PICK_IMAGE); return true; }
                catch (Exception e) { fileCallback.onReceiveValue(null); fileCallback=null; return false; }
            }
        });
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web,"agrifarmaAds",java.util.Collections.singleton(BuildConfig.WEB_ORIGIN),
                (view,message,origin,isMainFrame,reply) -> {
                    if (!isMainFrame || !sameOrigin(origin) || message.getType() != WebMessageCompat.TYPE_STRING) return;
                    receive(message.getData(),reply);
                });
        }
        consent = UserMessagingPlatform.getConsentInformation(this);
        ConsentRequestParameters params = new ConsentRequestParameters.Builder()
            .setTagForUnderAgeOfConsent(BuildConfig.UNDER_AGE).build();
        consent.requestConsentInfoUpdate(this,params,() ->
            UserMessagingPlatform.loadAndShowConsentFormIfRequired(this,error -> completeConsent()),
            error -> completeConsent());
        web.loadUrl(BuildConfig.WEB_URL);
    }

    private boolean sameOrigin(Uri uri) {
        if (uri == null || !"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null) return false;
        int port = uri.getPort();
        String origin = "https://" + uri.getHost().toLowerCase(java.util.Locale.ROOT) + (port == -1 || port == 443 ? "" : ":"+port);
        return origin.equalsIgnoreCase(BuildConfig.WEB_ORIGIN);
    }

    private void completeConsent() {
        if (destroyed || consent == null) return;
        adReadiness.updateConsent(consent.canRequestAds());
        if (!adReadiness.beginInitialization()) return;
        RequestConfiguration.Builder config = new RequestConfiguration.Builder();
        config.setTagForChildDirectedTreatment(BuildConfig.CHILD_DIRECTED
            ? RequestConfiguration.TAG_FOR_CHILD_DIRECTED_TREATMENT_TRUE
            : RequestConfiguration.TAG_FOR_CHILD_DIRECTED_TREATMENT_FALSE);
        config.setTagForUnderAgeOfConsent(BuildConfig.UNDER_AGE
            ? RequestConfiguration.TAG_FOR_UNDER_AGE_OF_CONSENT_TRUE
            : RequestConfiguration.TAG_FOR_UNDER_AGE_OF_CONSENT_FALSE);
        MobileAds.setRequestConfiguration(config.build());
        MobileAds.initialize(this, status -> runOnUiThread(() -> { if (!destroyed) adReadiness.finishInitialization(); }));
    }

    private void openPrivacy(JavaScriptReplyProxy reply, String id) {
        if (consent == null || !adReadiness.hasConsentUpdate() || !adReadiness.beginPrivacy()) {
            if (reply != null) send(reply,id,"unavailable");
            else Toast.makeText(this,R.string.privacy_loading,Toast.LENGTH_SHORT).show();
            return;
        }
        if (consent.getPrivacyOptionsRequirementStatus() == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED) {
            UserMessagingPlatform.showPrivacyOptionsForm(this,error -> {
                adReadiness.endPrivacy();
                completeConsent();
                if (reply != null) send(reply,id,error == null ? "done" : "unavailable");
                if (error != null) Toast.makeText(this,R.string.privacy_unavailable,Toast.LENGTH_SHORT).show();
            });
        } else {
            adReadiness.endPrivacy();
            completeConsent();
            if (reply != null) send(reply,id,"done");
            else Toast.makeText(this,R.string.privacy_not_required,Toast.LENGTH_SHORT).show();
        }
    }

    private void receive(String raw, JavaScriptReplyProxy reply) {
        if (raw == null || raw.length() > 256 || destroyed) return;
        try {
            JSONObject msg = new JSONObject(raw);
            String id = msg.optString("id"), action = msg.optString("action");
            if (!id.matches("[a-zA-Z0-9_-]{1,64}")) return;
            if ("privacy".equals(action)) { openPrivacy(reply,id); return; }
            if (!"reward".equals(action)) return;
            if (active != null || !resumed || !adReadiness.canRequest() || consent == null || !consent.canRequestAds() || BuildConfig.REWARDED_UNIT.isEmpty()) {
                send(reply,id,"unavailable"); return;
            }
            Request request = new Request(id,reply);
            active = request;
            long page = generation;
            handler.postDelayed(() -> { if (active == request && !showing) finishRequest(request,"unavailable"); },90000);
            RewardedAd.load(this,BuildConfig.REWARDED_UNIT,new AdRequest.Builder().build(),new RewardedAdLoadCallback() {
                @Override public void onAdFailedToLoad(LoadAdError error) { finishRequest(request,"unavailable"); }
                @Override public void onAdLoaded(RewardedAd ad) {
                    if (active != request || destroyed || !resumed || generation != page || !adReadiness.canRequest() || !consent.canRequestAds()) {
                        finishRequest(request,"unavailable"); return;
                    }
                    ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                        @Override public void onAdShowedFullScreenContent() {
                            if (active == request) { showing=true; send(request.reply,request.id,"shown"); }
                        }
                        @Override public void onAdFailedToShowFullScreenContent(AdError error) { finishRequest(request,"unavailable"); }
                        @Override public void onAdDismissedFullScreenContent() {
                            if (active != request) return;
                            showing=false; request.decision.onDismissed();
                            if (request.decision.canGrant()) finishRequest(request,"earned");
                            else handler.postDelayed(() -> { if (active == request) finishRequest(request,request.decision.canGrant() ? "earned" : "unavailable"); },2000);
                        }
                    });
                    try {
                        showing=true;
                        handler.postDelayed(() -> { if (active == request) finishRequest(request,request.decision.canGrant() ? "earned" : "unavailable"); },300000);
                        ad.show(MainActivity.this,reward -> {
                            if (active != request) return;
                            request.decision.onEarned();
                            if (request.decision.canGrant()) finishRequest(request,"earned");
                        });
                    } catch (RuntimeException error) { finishRequest(request,"unavailable"); }
                }
            });
        } catch (Exception ignored) { /* Invalid bridge message. */ }
    }

    private void send(JavaScriptReplyProxy reply, String id, String status) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return;
        try {
            JSONObject data = new JSONObject();
            data.put("id",id); data.put("status",status);
            reply.postMessage(data.toString());
        } catch (Exception ignored) {}
    }
    private void finishRequest(Request request, String status) {
        if (active != request) return;
        active=null; showing=false;
        send(request.reply,request.id,status);
    }
    @Override protected void onResume() { super.onResume(); resumed=true; if (web != null) web.onResume(); }
    @Override protected void onPause() { resumed=false; if (web != null) web.onPause(); super.onPause(); }
    @Override protected void onStop() {
        if (active != null && !showing) finishRequest(active,"unavailable");
        super.onStop();
    }
    @Override protected void onActivityResult(int code,int result,Intent data) {
        super.onActivityResult(code,result,data);
        if (code != PICK_IMAGE || fileCallback == null) return;
        java.util.ArrayList<Uri> selected = new java.util.ArrayList<>();
        if (result == RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                for (int i=0;i<Math.min(10,data.getClipData().getItemCount());i++) {
                    Uri uri=data.getClipData().getItemAt(i).getUri();
                    if (uri != null && "content".equals(uri.getScheme())) selected.add(uri);
                }
            } else if (data.getData()!=null && "content".equals(data.getData().getScheme())) selected.add(data.getData());
        }
        fileCallback.onReceiveValue(selected.isEmpty() ? null : selected.toArray(new Uri[0]));
        fileCallback=null;
    }
    @Override protected void onDestroy() {
        destroyed=true;
        if (active != null) finishRequest(active,"unavailable");
        handler.removeCallbacksAndMessages(null);
        if (fileCallback != null) { fileCallback.onReceiveValue(null); fileCallback=null; }
        if (web != null) { web.stopLoading(); web.destroy(); web=null; }
        super.onDestroy();
    }
}
