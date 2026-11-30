package com.jeollo.capture

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/**
 * 수집 대기열 (SharedPreferences). 앱이 실행되면 JS 가 꺼내 서버로 전송하고 비운다.
 * - 금융 거래로 보이는 메시지만 저장 (1차 필터). 개인 문자는 저장하지 않고 즉시 버린다.
 * - 최대 300건 보관, 초과 시 오래된 것부터 삭제.
 */
object CaptureStore {
  private const val PREFS = "jeollo_capture"
  private const val KEY_QUEUE = "queue"
  private const val KEY_SMS = "sms_enabled"
  private const val KEY_NOTI = "noti_enabled"
  private const val KEY_PACKAGES = "allowed_packages"
  private const val MAX = 300

  private val FINANCIAL = Regex("(승인|취소|입금|출금|이체|결제|사용|ATM|잔액)")
  private val AMOUNT = Regex("[0-9][0-9,]*\\s*원|[0-9]{1,3}(,[0-9]{3})+")

  fun looksFinancial(text: String): Boolean = FINANCIAL.containsMatchIn(text) && AMOUNT.containsMatchIn(text)

  private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun setEnabled(ctx: Context, sms: Boolean, noti: Boolean) {
    prefs(ctx).edit().putBoolean(KEY_SMS, sms).putBoolean(KEY_NOTI, noti).apply()
  }
  fun smsEnabled(ctx: Context) = prefs(ctx).getBoolean(KEY_SMS, false)
  fun notificationEnabled(ctx: Context) = prefs(ctx).getBoolean(KEY_NOTI, false)

  fun setAllowedPackages(ctx: Context, packages: List<String>) {
    prefs(ctx).edit().putStringSet(KEY_PACKAGES, packages.toSet()).apply()
  }
  fun allowedPackages(ctx: Context): Set<String> = prefs(ctx).getStringSet(KEY_PACKAGES, emptySet()) ?: emptySet()

  @Synchronized
  fun add(ctx: Context, source: String, text: String, title: String?, packageName: String?, receivedAt: Long) {
    val arr = JSONArray(prefs(ctx).getString(KEY_QUEUE, "[]"))
    val item = JSONObject()
      .put("id", UUID.randomUUID().toString())
      .put("source", source)
      .put("text", text.take(1000))
      .put("title", title?.take(200))
      .put("packageName", packageName)
      .put("receivedAt", receivedAt)
    arr.put(item)
    val trimmed = JSONArray()
    val start = if (arr.length() > MAX) arr.length() - MAX else 0
    for (i in start until arr.length()) trimmed.put(arr.get(i))
    prefs(ctx).edit().putString(KEY_QUEUE, trimmed.toString()).apply()
  }

  @Synchronized
  fun drain(ctx: Context): String {
    val q = prefs(ctx).getString(KEY_QUEUE, "[]") ?: "[]"
    prefs(ctx).edit().putString(KEY_QUEUE, "[]").apply()
    return q
  }

  fun count(ctx: Context): Int = JSONArray(prefs(ctx).getString(KEY_QUEUE, "[]")).length()
}
