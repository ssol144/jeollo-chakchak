package com.jeollo.capture

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony

/** 새 문자 수신 시 금융 거래 문자만 대기열에 저장 (사용자가 앱에서 문자 연동을 켠 경우에만) */
class SmsReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
    if (!CaptureStore.smsEnabled(context)) return
    val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
    // 긴 문자는 여러 조각으로 오므로 발신번호별로 합친다
    messages.groupBy { it.originatingAddress ?: "" }.forEach { (_, parts) ->
      val body = parts.joinToString("") { it.messageBody ?: "" }
      if (CaptureStore.looksFinancial(body)) {
        CaptureStore.add(context, "SMS", body, null, null, parts.first().timestampMillis)
      }
    }
  }
}
