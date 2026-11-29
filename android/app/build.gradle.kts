import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val generatedWebAssetsDir = layout.buildDirectory.dir("generated/webAssets")

val copyWebAssets by tasks.registering(Sync::class) {
    val distDir = rootProject.file("../dist")
    doFirst {
        if (!distDir.resolve("index.html").exists()) {
            throw GradleException("Missing built web assets at ${distDir.absolutePath}. Run `npm run build` first.")
        }
    }
    from(distDir)
    into(generatedWebAssetsDir.map { it.dir("www") })
}

android {
    namespace = "io.github.roadofriot.chessnova3d"
    compileSdk = 35

    defaultConfig {
        applicationId = "io.github.roadofriot.chessnova3d"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        buildConfig = true
    }

    sourceSets {
        getByName("main").assets.srcDir(generatedWebAssetsDir)
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}

tasks.named("preBuild") {
    dependsOn(copyWebAssets)
}

dependencies {
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.appcompat:appcompat:1.7.1")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.webkit:webkit:1.14.0")
}
