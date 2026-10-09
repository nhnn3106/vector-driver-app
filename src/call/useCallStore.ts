import { create } from 'zustand';

import type { CallClient, CallState } from './callClient';

export const IDLE_CALL_STATE: CallState = {
  phase: 'idle',
  callId: null,
  orderId: null,
  orderCode: null,
  direction: null,
  peerName: null,
  connectedAt: null,
  muted: false,
  speakerOn: false,
  endMessage: null,
};

interface CallStore {
  /** null khi chưa đăng nhập — CallManager tạo/huỷ theo phiên. */
  client: CallClient | null;
  state: CallState;
}

export const useCallStore = create<CallStore>(() => ({ client: null, state: IDLE_CALL_STATE }));

export const isCallBusy = (state: CallState) => state.phase !== 'idle' && state.phase !== 'ended';

/** Gọi thoại cho doanh nghiệp đặt đơn (chat-service tự xác định người nhận theo đơn). */
export function startOrderCall(orderId: string, orderCode?: string | null): void {
  void useCallStore.getState().client?.start(orderId, orderCode);
}
