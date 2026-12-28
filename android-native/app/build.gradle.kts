plugins {
    id("com.android.application")
}

android {
    namespace = "com.gabigtr123.pixelstride.nativealpha"
    val useAndroid18Preview = providers.gradleProperty("android18Preview").orNull?.toBoolean() == true
    if (useAndroid18Preview) {
        compileSdkPreview = "Dev"
    } else {
        compileSdk = 37
    }

    defaultConfig {
        applicationId = "com.gabigtr123.pixelstride"
        minSdk = 35
        if (useAndroid18Preview) {
            targetSdkPreview = "Dev"
        } else {
            targetSdk = 37
        }
        versionCode = 80700
        versionName = "8.7.0-beta.1"
    }

    androidResources {
        localeFilters += listOf("en", "ro")
    }

    val keystorePath = providers.environmentVariable("KEYSTORE_PATH").orNull
    signingConfigs {
        create("release") {
            if (!keystorePath.isNullOrBlank()) {
                storeFile = file(keystorePath)
                storePassword = providers.environmentVariable("KEYSTORE_PASSWORD").orNull
                keyAlias = providers.environmentVariable("KEY_ALIAS").orNull
                keyPassword = providers.environmentVariable("KEY_PASSWORD").orNull
            }
            enableV1Signing = false
            enableV2Signing = true
            enableV3Signing = true
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-preview"
        }
        release {
            if (!keystorePath.isNullOrBlank()) {
                signingConfig = signingConfigs.getByName("release")
            }
            isMinifyEnabled = true
            isShrinkResources = true
            vcsInfo {
                include = false
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
        }
    }

    packaging {
        resources {
            excludes += setOf(
                "DebugProbesKt.bin",
                "kotlin/**/*.kotlin_builtins",
                "META-INF/*.version",
            )
        }
    }

    dependenciesInfo {
        includeInApk = false
        includeInBundle = false
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_21
        targetCompatibility = JavaVersion.VERSION_21
    }
}

kotlin {
    jvmToolchain(21)
}

dependencies {
    implementation("androidx.core:core-ktx:1.20.0")
    implementation("androidx.activity:activity-ktx:1.13.0")
    implementation("androidx.core:core-splashscreen:1.2.0")
    implementation("androidx.customview:customview:1.2.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20261213")
}
