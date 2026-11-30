package com.jeollo.capture

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * 금융 앱 알림 수신 서비스 - 사용자가 '알림 접근'을 허용해야 동작한다.
 * 허용 목록(금융 앱 패키지)에 있는 앱의 알림만 보고, 그 외 앱(메신저 등) 알림은 즉시 무시한다.
 */
class FinancialNotificationListener : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification) {
    val ctx = applicationContext
    if (!CaptureStore.notificationEnabled(ctx)) return
    if (sbn.packageName !in CaptureStore.allowedPackages(ctx)) return
    val extras = sbn.notification.extras
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()
    val text = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString() ?: return
    val merged = listOfNotNull(title, text).joinToString("\n")
    if (!CaptureStore.looksFinancial(merged)) return
    CaptureStore.add(ctx, "NOTIFICATION", text, title, sbn.packageName, sbn.postTime)
  }
}
