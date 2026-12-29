pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "urus-diri-android"

include(":app")

// Layanan suara tiruan untuk uji di emulator. Tidak ikut dibangun kecuali diminta: -Ptiruan
if (providers.gradleProperty("tiruan").isPresent) include(":suara-tiruan")
