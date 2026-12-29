plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "tiruan"
    compileSdk = 36
    // targetSdk 30: masih boleh membaca naskah dari `settings put global urus_suara`.
    defaultConfig {
        applicationId = "tiruan.suara"
        minSdk = 28
        targetSdk = 30
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    lint { checkReleaseBuilds = false }
}

kotlin { compilerOptions { jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17 } }
