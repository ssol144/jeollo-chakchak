package com.jeollo.capture

import android.content.ComponentName
import android.content.Intent
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class JeolloCaptureModule : Module() {
  private val context get() = requireNotNull(appContext.reactContext) { "React context unavailable" }

  override fun definition() = ModuleDefinition {
    Name("JeolloCapture")

    Function("setEnabled") { sms: Boolean, notification: Boolean ->
      CaptureStore.setEnabled(context, sms, notification)
    }

    Function("setAllowedPackages") { packages: List<String> ->
      CaptureStore.setAllowedPackages(context, packages)
    }

    // 실제 OS 설정값을 조회 (추측하지 않음)
    Function("isNotificationAccessGranted") {
      NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)
    }

    Function("openNotificationAccessSettings") {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      // Android 11+ : 절로착착 상세 화면으로 바로 이동 시도
      if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
        val detail = Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).apply {
          putExtra(
            Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
            ComponentName(context, FinancialNotificationListener::class.java).flattenToString()
          )
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
          context.startActivity(detail)
          return@Function
        } catch (_: Exception) {
          // 일부 제조사 기기는 상세 화면을 지원하지 않음 → 목록 화면으로
        }
      }
      context.startActivity(intent)
    }

    Function("getPendingCount") { CaptureStore.count(context) }

    Function("drainQueue") { CaptureStore.drain(context) }
  }
}
