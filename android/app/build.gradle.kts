import java.util.Properties
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val web = rootProject.projectDir.resolve("../public")

// Alamat situsnya. Untuk uji: -Pasal=http://localhost:8798 (lewat `adb reverse`).
val asal = (findProperty("asal") as String? ?: "https://urus-diri-sendiri.pages.dev").trimEnd('/')
val lokal = asal.startsWith("http://localhost:")

require(asal.startsWith("https://") || lokal) {
    "Alamat harus https, atau http://localhost untuk uji."
}

// Kunci rilis disimpan di luar repo. Isinya: berkas, sandi, alias.
val berkasKunci =
    file(
        findProperty("kunci") as String?
            ?: "${System.getProperty("user.home")}/.urus-diri/kunci.properties"
    )
val kunciRilis =
    Properties().apply { if (berkasKunci.exists()) berkasKunci.reader().use { load(it) } }

android {
    namespace = "io.github.atiohaidar.urusdiri"
    compileSdk = 36

    defaultConfig {
        applicationId = "io.github.atiohaidar.urusdiri"
        minSdk = 28
        targetSdk = 36
        // Untuk uji di HP sungguhan: -Pdampingan memasang aplikasi terpisah, jadi data aslinya
        // tidak tersentuh.
        if (lokal && providers.gradleProperty("dampingan").isPresent) applicationIdSuffix = ".uji"
        versionCode = (findProperty("nomor") as String?)?.toInt() ?: 1
        versionName = "1.0"
        buildConfigField("String", "ASAL", "\"$asal\"")
        buildConfigField(
            "String",
            "CSP",
            "\"${web.resolve("_headers").readLines().first { "Content-Security-Policy:" in it }.substringAfter(":").trim()}\"",
        )
        manifestPlaceholders["polos"] = lokal.toString()
    }
    signingConfigs {
        if (kunciRilis.isNotEmpty())
            create("rilis") {
                storeFile = berkasKunci.resolveSibling(kunciRilis.getProperty("berkas"))
                storePassword = kunciRilis.getProperty("sandi")
                keyAlias = kunciRilis.getProperty("alias")
                keyPassword = kunciRilis.getProperty("sandi")
            }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "aturan-r8.pro")
            signingConfig = signingConfigs.findByName("rilis")
        }
    }
    buildFeatures { buildConfig = true }
    androidResources { localeFilters += "in" }
    dependenciesInfo {
        includeInApk = false
        includeInBundle = false
    }
    packaging {
        resources.excludes +=
            setOf("META-INF/**", "kotlin/**", "DebugProbesKt.bin", "**/*.kotlin_builtins")
    }
    lint { checkReleaseBuilds = false }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

kotlin { compilerOptions { jvmTarget = JvmTarget.JVM_17 } }

dependencies {
    // Satu-satunya pustaka: jembatan JavaScript yang dibatasi per alamat situs.
    implementation("androidx.webkit:webkit:1.14.0")
    testImplementation("junit:junit:4.13.2")
}

// Kerangka web ikut dibawa supaya buka pertama tetap jalan tanpa internet. Sesudahnya service
// worker yang memegang.
abstract class SalinWeb : DefaultTask() {
    @get:InputFiles
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val asal: ConfigurableFileCollection
    @get:Internal abstract val akar: DirectoryProperty
    @get:OutputDirectory abstract val hasil: DirectoryProperty
    @get:Inject abstract val berkas: FileSystemOperations

    @TaskAction
    fun salin() {
        berkas.sync {
            from(akar) {
                exclude("_headers", "sw.js")
                into("web")
            }
            into(hasil)
        }
    }
}

val salinWeb =
    tasks.register<SalinWeb>("salinWeb") {
        asal.from(fileTree(web))
        akar.set(web)
    }

androidComponents.onVariants {
    it.sources.assets?.addGeneratedSourceDirectory(salinWeb, SalinWeb::hasil)
}
