package com.mi.snapi_app

import android.Manifest
import android.content.pm.PackageManager
import android.app.DownloadManager
import android.content.Intent
import android.net.Uri
import android.os.Environment
import android.webkit.URLUtil
import android.widget.Toast
import android.os.Build
import android.os.Bundle
import androidx.activity.result.contract.ActivityResultContracts
import android.util.Log
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private val notificationsPermission = registerForActivityResult(
    ActivityResultContracts.RequestPermission()
  ) {}
  private val localNetworkPermission = registerForActivityResult(
    ActivityResultContracts.RequestPermission()
  ) { startBackend() }
  private val downloadPermission = registerForActivityResult(
    ActivityResultContracts.RequestPermission()
  ) { granted ->
    val download = pendingDownload
    pendingDownload = null
    if (granted && download != null) enqueueDownload(download.first, download.second)
  }
  private var pendingDownload: Pair<String, String>? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    if (Build.VERSION.SDK_INT >= 37 &&
      checkSelfPermission(Manifest.permission.ACCESS_LOCAL_NETWORK) != PackageManager.PERMISSION_GRANTED
    ) {
      localNetworkPermission.launch(Manifest.permission.ACCESS_LOCAL_NETWORK)
    } else {
      startBackend()
    }
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webView.setDownloadListener { url, _, disposition, mime, _ ->
      val uri = Uri.parse(url)
      if (uri.scheme == "http" && uri.host == "127.0.0.1" && uri.port == 3000 &&
        uri.path?.matches(Regex("/files/[0-9a-fA-F-]{36}")) == true
      ) {
        val name = URLUtil.guessFileName(url, disposition, mime)
        if (Build.VERSION.SDK_INT <= 28 && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
          pendingDownload = url to name
          downloadPermission.launch(Manifest.permission.WRITE_EXTERNAL_STORAGE)
        } else enqueueDownload(url, name)
      }
    }
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        webView.evaluateJavascript("window.snapiHandleBack?.() === true") { handled ->
          if (handled != "true" && !isFinishing) {
            isEnabled = false
            try { onBackPressedDispatcher.onBackPressed() }
            finally { isEnabled = true }
          }
        }
      }
    })
  }

  private fun startBackend() {
    val service = Intent(this, BackendService::class.java)
    if (Build.VERSION.SDK_INT >= 26) startForegroundService(service) else startService(service)
    if (Build.VERSION.SDK_INT >= 33 &&
      checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) notificationsPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
  }

  private fun enqueueDownload(url: String, suggested: String) {
    val name = suggested.substringAfterLast('/').substringAfterLast(92.toChar()).take(180)
      .takeUnless { it.isBlank() || it == "." || it == ".." } ?: "Snapi-file"
    try {
      val manager = getSystemService(DownloadManager::class.java)
      manager.enqueue(DownloadManager.Request(Uri.parse(url))
        .setTitle(name)
        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
        .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS,
          System.currentTimeMillis().toString() + "-" + name))
      Toast.makeText(this, "Загрузка началась", Toast.LENGTH_SHORT).show()
    } catch (error: Exception) {
      Log.w("SnapiDownload", "Could not enqueue attachment", error)
      Toast.makeText(this, "Не удалось начать скачивание", Toast.LENGTH_SHORT).show()
    }
  }
}
