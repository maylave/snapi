package com.mi.snapi_app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.util.Log
import org.json.JSONArray
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

class BackendService : Service() {
  private external fun runBackend(directory: String, notificationToken: String): Int
  private val token = UUID.randomUUID().toString()
  private val notificationPoller = Executors.newSingleThreadScheduledExecutor()
  private var notificationId = 2
  private var multicastLock: WifiManager.MulticastLock? = null
  private val manager get() = getSystemService(NotificationManager::class.java)

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    if (Build.VERSION.SDK_INT >= 26) {
      manager.createNotificationChannel(NotificationChannel("sync", "Синхронизация Snapi", NotificationManager.IMPORTANCE_LOW))
      manager.createNotificationChannel(NotificationChannel("messages", "Сообщения Snapi", NotificationManager.IMPORTANCE_HIGH))
    }
    startForeground(1, notification("sync", "Snapi", "Синхронизация в локальной сети")
      .setOngoing(true).build())

    multicastLock = applicationContext.getSystemService(WifiManager::class.java)
      ?.createMulticastLock("Snapi discovery")?.apply { acquire() }
    notificationPoller.scheduleWithFixedDelay(::pollNotifications, 1, 2, TimeUnit.SECONDS)
    thread(name = "Snapi backend") {
      try {
        val folder = File(filesDir, "backend")
        check(folder.isDirectory || folder.mkdirs())
        assets.open("snapi-server.cjs").use { input ->
          File(folder, "snapi-server.cjs").outputStream().use { output -> input.copyTo(output) }
        }
        System.loadLibrary("node")
        System.loadLibrary("snapi_backend")
        val status = runBackend(folder.absolutePath, token)
        Log.e("SnapiBackend", "Backend stopped with status " + status)
      } catch (error: Throwable) {
        Log.e("SnapiBackend", "Embedded backend failed to start", error)
      } finally {
        stopSelf()
      }
    }
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int = START_STICKY

  override fun onDestroy() {
    notificationPoller.shutdownNow()
    multicastLock?.release()
    super.onDestroy()
    // Node is embedded in this service's dedicated process and cannot be started twice there.
    android.os.Process.killProcess(android.os.Process.myPid())
  }

  @Suppress("DEPRECATION")
  private fun notification(channel: String, title: String, body: String): Notification.Builder {
    val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, channel)
      else Notification.Builder(this).setPriority(if (channel == "messages") Notification.PRIORITY_HIGH else Notification.PRIORITY_LOW)
    return builder.setSmallIcon(android.R.drawable.stat_notify_chat).setContentTitle(title)
      .setContentText(body).setStyle(Notification.BigTextStyle().bigText(body)).setContentIntent(open)
  }

  private fun pollNotifications() {
    if (Build.VERSION.SDK_INT >= 33 &&
      checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
    val connection = URL("http://127.0.0.1:3000/android/notifications").openConnection() as HttpURLConnection
    try {
      connection.setRequestProperty("Authorization", "Bearer " + token)
      connection.connectTimeout = 1200
      connection.readTimeout = 1200
      if (connection.responseCode != 200) return
      val events = JSONArray(connection.inputStream.bufferedReader().use { it.readText() })
      for (index in 0 until events.length()) {
        val item = events.getJSONObject(index)
        manager.notify(notificationId++, notification("messages", item.getString("title"), item.getString("body"))
          .setAutoCancel(true).build())
      }
    } catch (_: java.io.IOException) {
      // The embedded server can still be starting.
    } catch (error: Exception) {
      Log.w("SnapiBackend", "Could not display notification", error)
    } finally {
      connection.disconnect()
    }
  }
}
