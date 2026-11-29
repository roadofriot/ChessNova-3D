package io.github.roadofriot.chessnova3d

import android.annotation.SuppressLint
import android.content.ContentValues
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.speech.tts.TextToSpeech
import android.util.Base64
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.DownloadListener
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream
import java.io.IOException
import java.util.Locale

/**
 * Hosts the bundled ChessNova 3D Vite/Three.js application inside a hardware-accelerated
 * WebView served from https://localhost/ so ES modules, Module Web Workers, WebGL2, and
 * persistent localStorage behave identically to a secure origin.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var lastBackPressMs = 0L
    private var tts: TextToSpeech? = null
    @Volatile
    private var ttsReady = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        configureSystemBars()
        initTextToSpeech()

        val root = FrameLayout(this).apply {
            setBackgroundColor(OBSIDIAN_COLOR)
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        // Apply safe-area system bar insets to the container so HUD controls never overlap
        // display cutouts or navigation bars.
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        val assetLoader = WebViewAssetLoader.Builder()
            .setDomain(APP_HOST)
            .addPathHandler("/", LocalWebAssetPathHandler())
            .build()

        if (BuildConfig.DEBUG) {
            WebView.setWebContentsDebuggingEnabled(true)
        }

        webView = WebView(this).apply {
            setBackgroundColor(OBSIDIAN_COLOR)
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            overScrollMode = View.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                useWideViewPort = true
                loadWithOverviewMode = true
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                allowFileAccess = false
                allowContentAccess = false
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            }

            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(msg: ConsoleMessage): Boolean {
                    val text = "${msg.sourceId()}:${msg.lineNumber()} ${msg.message()}"
                    when (msg.messageLevel()) {
                        ConsoleMessage.MessageLevel.ERROR -> Log.e(TAG, text)
                        ConsoleMessage.MessageLevel.WARNING -> Log.w(TAG, text)
                        else -> Log.d(TAG, text)
                    }
                    return true
                }
            }

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    val uri = request.url
                    if (uri.host == APP_HOST) {
                        return false
                    }
                    if (uri.scheme == "http" || uri.scheme == "https") {
                        openExternalUri(uri)
                        return true
                    }
                    return false
                }
            }

            setDownloadListener(DownloadListener { url, _, _, mimeType, _ ->
                if (url.startsWith("data:image/")) {
                    saveDataUrlImage(url, mimeType)
                } else {
                    openExternalUri(Uri.parse(url))
                }
            })

            addJavascriptInterface(ChessNovaNativeBridge(), "ChessNovaNativeBridge")
        }

        root.addView(
            webView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        setContentView(root)

        registerBackHandler()

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState)
        } else {
            webView.loadUrl(ENTRY_URL)
        }
    }

    private fun configureSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.isAppearanceLightStatusBars = false
        controller.isAppearanceLightNavigationBars = false
    }

    private fun registerBackHandler() {
        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    webView.evaluateJavascript(CLOSE_OVERLAY_JS) { result ->
                        if (result == "true") {
                            return@evaluateJavascript
                        }
                        if (webView.canGoBack()) {
                            webView.goBack()
                            return@evaluateJavascript
                        }
                        val now = System.currentTimeMillis()
                        if (now - lastBackPressMs < BACK_EXIT_WINDOW_MS) {
                            finish()
                        } else {
                            lastBackPressMs = now
                            Toast.makeText(
                                this@MainActivity,
                                "Press back again to exit ChessNova 3D",
                                Toast.LENGTH_SHORT
                            ).show()
                        }
                    }
                }
            }
        )
    }

    private fun openExternalUri(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (err: Exception) {
            Log.w(TAG, "Unable to open external URI: $uri", err)
        }
    }

    private fun saveDataUrlImage(dataUrl: String, fallbackMime: String?) {
        val commaIndex = dataUrl.indexOf(',')
        if (commaIndex <= 0) return

        val header = dataUrl.substring(5, commaIndex)
        val mime = header.substringBefore(';').ifBlank { fallbackMime ?: "image/png" }
        val ext = if (mime.contains("jpeg")) "jpg" else "png"
        val base64Payload = dataUrl.substring(commaIndex + 1)

        val bytes = try {
            Base64.decode(base64Payload, Base64.DEFAULT)
        } catch (err: IllegalArgumentException) {
            Log.e(TAG, "Invalid base64 image payload", err)
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val filename = "chessnova-profile-${System.currentTimeMillis()}.$ext"
            val values = ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, filename)
                put(MediaStore.Images.Media.MIME_TYPE, mime)
                put(
                    MediaStore.Images.Media.RELATIVE_PATH,
                    "${Environment.DIRECTORY_PICTURES}/ChessNova3D"
                )
            }
            val resolver = contentResolver
            val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
            if (uri != null) {
                try {
                    resolver.openOutputStream(uri)?.use { it.write(bytes) }
                    Toast.makeText(
                        this,
                        "Saved image to Pictures/ChessNova3D",
                        Toast.LENGTH_SHORT
                    ).show()
                    return
                } catch (err: IOException) {
                    Log.e(TAG, "Failed saving share card", err)
                }
            }
        }
        Toast.makeText(this, "Could not save image", Toast.LENGTH_SHORT).show()
    }

    private fun initTextToSpeech() {
        try {
            tts = TextToSpeech(applicationContext) { status ->
                if (status == TextToSpeech.SUCCESS) {
                    val res = tts?.setLanguage(Locale.US)
                    ttsReady = res != TextToSpeech.LANG_MISSING_DATA &&
                        res != TextToSpeech.LANG_NOT_SUPPORTED
                } else {
                    ttsReady = false
                }
            }
        } catch (err: Exception) {
            Log.w(TAG, "TextToSpeech init unavailable", err)
            ttsReady = false
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
    }

    override fun onPause() {
        webView.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        ttsReady = false
        try {
            tts?.stop()
            tts?.shutdown()
        } catch (_: Exception) {
        }
        tts = null
        (webView.parent as? ViewGroup)?.removeView(webView)
        webView.destroy()
        super.onDestroy()
    }

    private inner class ChessNovaNativeBridge {
        @JavascriptInterface
        fun getPlatformInfo(): String {
            return """{"platform":"android","package":"${BuildConfig.APPLICATION_ID}","versionName":"${BuildConfig.VERSION_NAME}","versionCode":${BuildConfig.VERSION_CODE},"sdkInt":${Build.VERSION.SDK_INT},"adsBridgeReady":true,"billingBridgeReady":true,"ttsReady":$ttsReady}"""
        }

        @JavascriptInterface
        fun speakText(text: String, volume: Float, rate: Float) {
            val clean = text.trim().take(240)
            if (clean.isEmpty()) return
            runOnUiThread {
                val engine = tts ?: return@runOnUiThread
                if (!ttsReady) return@runOnUiThread
                try {
                    engine.setSpeechRate(rate.coerceIn(0.65f, 1.6f))
                    val params = Bundle().apply {
                        putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume.coerceIn(0f, 1f))
                    }
                    engine.speak(clean, TextToSpeech.QUEUE_FLUSH, params, "chessnova-tts")
                } catch (err: Exception) {
                    Log.w(TAG, "Native TTS speak failed", err)
                }
            }
        }

        @JavascriptInterface
        fun stopSpeech() {
            runOnUiThread {
                try {
                    tts?.stop()
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun requestAdPlacement(placementId: String) {
            Log.d(TAG, "Native ad placement requested: $placementId")
        }

        @JavascriptInterface
        fun launchBillingFlow(skuId: String): String {
            Log.d(TAG, "Google Play Billing flow requested for SKU: $skuId")
            return "Google Play Billing adapter bridge ready for SKU '$skuId' (attach Play Billing Library & Play Console product ID to activate)."
        }
    }

    /**
     * Serves bundled files from assets/www/ with explicit MIME types so ES modules and
     * Module Web Workers never fail due to ambiguous platform MIME guessing.
     */
    private inner class LocalWebAssetPathHandler : WebViewAssetLoader.PathHandler {
        override fun handle(path: String): WebResourceResponse {
            val clean = path.trimStart('/').ifEmpty { "index.html" }
            if (clean.split('/').any { it == ".." }) {
                return notFoundResponse()
            }
            return try {
                val stream = assets.open("$WEB_ROOT/$clean")
                val mime = resolveMimeType(clean)
                val encoding = if (isTextMime(mime)) "utf-8" else null
                WebResourceResponse(
                    mime,
                    encoding,
                    200,
                    "OK",
                    mapOf("Access-Control-Allow-Origin" to "*"),
                    stream
                )
            } catch (_: IOException) {
                notFoundResponse()
            }
        }

        private fun notFoundResponse(): WebResourceResponse = WebResourceResponse(
            "text/plain",
            "utf-8",
            404,
            "Not Found",
            emptyMap(),
            ByteArrayInputStream(ByteArray(0))
        )

        private fun resolveMimeType(path: String): String {
            return when (path.substringAfterLast('.', "").lowercase()) {
                "html", "htm" -> "text/html"
                "js", "mjs" -> "application/javascript"
                "css" -> "text/css"
                "json" -> "application/json"
                "svg" -> "image/svg+xml"
                "png" -> "image/png"
                "jpg", "jpeg" -> "image/jpeg"
                "webp" -> "image/webp"
                "woff" -> "font/woff"
                "woff2" -> "font/woff2"
                "wasm" -> "application/wasm"
                "txt" -> "text/plain"
                else -> "application/octet-stream"
            }
        }

        private fun isTextMime(mime: String): Boolean {
            return mime.startsWith("text/") ||
                mime == "application/javascript" ||
                mime == "application/json" ||
                mime == "image/svg+xml"
        }
    }

    companion object {
        private const val TAG = "ChessNova3D"
        private const val APP_HOST = "localhost"
        private const val ENTRY_URL = "https://localhost/index.html"
        private const val WEB_ROOT = "www"
        private const val BACK_EXIT_WINDOW_MS = 2000L
        private val OBSIDIAN_COLOR = Color.parseColor("#0B0C10")

        private const val CLOSE_OVERLAY_JS = """
            (function() {
              var overlay = document.querySelector('[role="dialog"], aside[aria-label="Chess Analysis and Training Inspector"], button[aria-label="Hide controls"], button[aria-label="Dismiss hint"]');
              if (overlay) {
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
                return true;
              }
              return false;
            })()
        """
    }
}
