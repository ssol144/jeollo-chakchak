/**
 * 오프라인 대기열 - 인터넷이 끊긴 상태에서 등록한 거래를 휴대폰에 임시 저장했다가
 * 연결되면 서버로 전송한다. clientRequestId 로 서버에서 중복 등록을 막는다(멱등).
 */
import NetInfo from '@react-native-community/netinfo';
import type { TransactionCreateInput } from '@jeollo/shared';
import { api, ApiError } from './api';
import { plain } from './storage';

const KEY = 'jc_offline_queue';
type Pending = Omit<TransactionCreateInput, 'occurredAt'> & {
  occurredAt: string;
  clientRequestId: string;
};

export async function queueTransaction(tx: Pending) {
  const q = await plain.getJSON<Pending[]>(KEY, []);
  q.push(tx);
  await plain.setJSON(KEY, q);
}

export const pendingTransactions = () => plain.getJSON<Pending[]>(KEY, []);

export async function flushQueue(): Promise<{ sent: number; failed: number }> {
  const q = await pendingTransactions();
  if (!q.length) return { sent: 0, failed: 0 };
  const remain: Pending[] = [];
  let sent = 0;
  for (const tx of q) {
    try {
      await api.post('/api/transactions', tx);
      sent++;
    } catch (e) {
      // 입력값 오류(400)는 재시도해도 실패하므로 버리고, 네트워크 오류만 남긴다
      if (!(e instanceof ApiError) || e.status === 0 || e.status >= 500) remain.push(tx);
    }
  }
  await plain.setJSON(KEY, remain);
  await api
    .post('/api/sync/report', {
      status: remain.length ? (sent ? 'PARTIAL' : 'FAILED') : 'SUCCESS',
      added: sent,
    })
    .catch(() => undefined);
  return { sent, failed: remain.length };
}

let started = false;
/** 네트워크가 다시 연결되면 자동 전송 */
export function startAutoFlush() {
  if (started) return;
  started = true;
  NetInfo.addEventListener((s) => {
    if (s.isConnected) void flushQueue();
  });
}
