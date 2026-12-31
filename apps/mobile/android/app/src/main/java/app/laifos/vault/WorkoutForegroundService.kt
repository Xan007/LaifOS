package app.laifos.vault

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat

/**
 * Keeps workout voice cues alive under Android background / Doze restrictions
 * using a quiet mediaPlayback foreground notification and a bounded partial WakeLock.
 */
class WorkoutForegroundService : Service() {
    private var wakeLock: PowerManager.WakeLock? = null
    private var inForeground = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = intent?.action ?: ACTION_START
        if (action == ACTION_STOP) {
            releaseWakeLock()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE)
            } else {
                @Suppress("DEPRECATION")
                stopForeground(true)
            }
            inForeground = false
            stopSelf()
            return START_NOT_STICKY
        }

        val title = sanitizeText(intent?.getStringExtra(EXTRA_TITLE), "Entreno en curso")
        val phase = sanitizeText(intent?.getStringExtra(EXTRA_PHASE), "LaifOS Entreno")
        ensureChannel()
        val notification = buildNotification(title, phase)

        if (!inForeground) {
            inForeground = true
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
                } else {
                    startForeground(NOTIFICATION_ID, notification)
                }
            } catch (_: Throwable) {
                inForeground = false
                stopSelf()
                return START_NOT_STICKY
            }
            acquireWakeLock()
        } else {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            nm?.notify(NOTIFICATION_ID, notification)
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        releaseWakeLock()
        inForeground = false
        super.onDestroy()
    }

    private fun acquireWakeLock() {
        if (wakeLock?.isHeld == true) return
        try {
            val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
            val lock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "LaifOS:WorkoutAudio")
            lock.setReferenceCounted(false)
            lock.acquire(MAX_WAKELOCK_MS)
            wakeLock = lock
        } catch (_: Throwable) {
            // Never crash the service if the OS denies WakeLock.
        }
    }

    private fun releaseWakeLock() {
        try {
            wakeLock?.let { if (it.isHeld) it.release() }
        } catch (_: Throwable) {
            // Ignore release errors.
        }
        wakeLock = null
    }

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        if (nm.getNotificationChannel(CHANNEL_ID) != null) return
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Entreno activo",
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = "Mantiene activos los avisos de voz durante el entreno."
            setShowBadge(false)
            enableLights(false)
            enableVibration(false)
            setSound(null, null)
        }
        nm.createNotificationChannel(channel)
    }

    private fun buildNotification(title: String, phase: String): Notification {
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val piFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }
        val pendingIntent = PendingIntent.getActivity(this, 0, openIntent, piFlags)

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(phase)
            .setCategory(NotificationCompat.CATEGORY_WORKOUT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setContentIntent(pendingIntent)
            .build()
    }

    private fun sanitizeText(raw: String?, fallback: String): String {
        val clean = raw?.replace(Regex("[\\r\\n]+"), " ")?.trim().orEmpty()
        return if (clean.isEmpty()) fallback else clean.take(80)
    }

    companion object {
        const val ACTION_START = "app.laifos.vault.WORKOUT_START"
        const val ACTION_UPDATE = "app.laifos.vault.WORKOUT_UPDATE"
        const val ACTION_STOP = "app.laifos.vault.WORKOUT_STOP"
        const val EXTRA_TITLE = "title"
        const val EXTRA_PHASE = "phase"
        private const val CHANNEL_ID = "laifos_workout_active"
        private const val NOTIFICATION_ID = 4107
        private const val MAX_WAKELOCK_MS = 3L * 60L * 60L * 1000L
    }
}
