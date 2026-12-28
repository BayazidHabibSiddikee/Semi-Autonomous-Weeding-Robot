import java.net.URI

plugins { id("com.android.application") }

val webUrl = providers.gradleProperty("agriWebUrl").orElse("").get()
val appId = providers.gradleProperty("agriAdMobAppId").orElse("").get()
val unitId = providers.gradleProperty("agriRewardedUnitId").orElse("").get()
val packageId = providers.gradleProperty("agriApplicationId").orElse("com.agrifarma.game").get()
val underAge = providers.gradleProperty("agriUnderAge").orElse("").get()
val childDirected = providers.gradleProperty("agriChildDirected").orElse("").get()
fun checkedOrigin(url: String): String {
    if (url.isEmpty()) return ""
    val uri = URI(url)
    require(uri.scheme == "https" && uri.host != null && uri.rawUserInfo == null &&
        uri.rawQuery == null && uri.rawFragment == null && (uri.port == -1 || uri.port in 1..65535)) {
        "agriWebUrl must be an HTTPS URL without credentials, query or fragment."
    }
    return "https://" + uri.host + (if (uri.port == -1 || uri.port == 443) "" else ":${uri.port}")
}
val origin = checkedOrigin(webUrl)
fun quoted(value: String) = "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\""

android {
    namespace = "com.agrifarma.web"
    compileSdk = 36
    defaultConfig {
        applicationId = packageId
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
    }
    buildFeatures { buildConfig = true }
    buildTypes {
        debug {
            manifestPlaceholders["admobAppId"] = "ca-app-pub-3940256099942544~3347511713"
            buildConfigField("String", "WEB_URL", quoted(webUrl))
            buildConfigField("String", "WEB_ORIGIN", quoted(origin))
            buildConfigField("String", "REWARDED_UNIT", quoted("ca-app-pub-3940256099942544/5224354917"))
            buildConfigField("boolean", "UNDER_AGE", "true")
            buildConfigField("boolean", "CHILD_DIRECTED", "true")
        }
        release {
            manifestPlaceholders["admobAppId"] = appId.ifEmpty { "ca-app-pub-3940256099942544~3347511713" }
            buildConfigField("String", "WEB_URL", quoted(webUrl))
            buildConfigField("String", "WEB_ORIGIN", quoted(origin))
            buildConfigField("String", "REWARDED_UNIT", quoted(unitId))
            buildConfigField("boolean", "UNDER_AGE", if (underAge == "false") "false" else "true")
            buildConfigField("boolean", "CHILD_DIRECTED", if (childDirected == "false") "false" else "true")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
// A release artifact must never silently use test IDs or an unconfigured origin.
val validateRelease = tasks.register("validateAgriRelease") {
    doLast {
        require(origin.isNotEmpty() && !origin.contains(".invalid")) { "Set agriWebUrl to the deployed HTTPS game URL." }
        require(Regex("ca-app-pub-[0-9]{16}~[0-9]{10}").matches(appId) && !appId.contains("3940256099942544")) {
            "Set agriAdMobAppId to your registered AdMob app ID."
        }
        require(Regex("ca-app-pub-[0-9]{16}/[0-9]{10}").matches(unitId) && !unitId.contains("3940256099942544")) {
            "Set agriRewardedUnitId to your rewarded ad unit ID."
        }
        require(appId.substringBefore('~') == unitId.substringBefore('/')) { "AdMob publisher IDs must match." }
        require(underAge in listOf("true", "false")) { "Set agriUnderAge explicitly after audience review." }
        require(childDirected in listOf("true", "false")) { "Set agriChildDirected explicitly after audience review." }
        require(childDirected != "true" || underAge == "true") { "Child-directed builds must use under-age treatment." }
    }
}
tasks.matching { it.name == "preReleaseBuild" }.configureEach { dependsOn(validateRelease) }

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("com.google.android.gms:play-services-ads:25.6.0")
    implementation("com.google.android.ump:user-messaging-platform:4.0.0")
    testImplementation("junit:junit:4.13.2")
}
