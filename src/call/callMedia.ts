import { PermissionsAndroid, Platform } from 'react-native';
import { mediaDevices, RTCPeerConnection } from 'react-native-webrtc';
import InCallManager from 'react-native-incall-manager';

import type { CallMedia, MediaStreamLike, PeerConnectionLike } from './callClient';

/**
 * WebRTC native (react-native-webrtc) + InCallManager để đổ chuông hệ thống,
 * hồi chuông chờ, chuyển chế độ âm thanh cuộc gọi và đổi loa ngoài. Âm thanh
 * bên kia tự phát khi có track — native không cần thẻ <audio> như web.
 * Bản web nằm ở callMedia.web.ts.
 */
export function createCallMedia(): CallMedia {
  let audioSessionStarted = false;
  const startAudioSession = (ringback?: string) => {
    if (audioSessionStarted) return;
    audioSessionStarted = true;
    InCallManager.start({ media: 'audio', ringback });
  };

  return {
    createPeerConnection: (iceServers) =>
      new RTCPeerConnection({ iceServers }) as unknown as PeerConnectionLike,
    getMicrophone: async () => {
      if (Platform.OS === 'android') {
        const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
        if (result !== PermissionsAndroid.RESULTS.GRANTED) {
          throw new Error('Microphone permission denied');
        }
      }
      const stream = await mediaDevices.getUserMedia({ audio: true, video: false });
      startAudioSession();
      return stream as unknown as MediaStreamLike;
    },
    playRemote: () => undefined,
    stopRemote: () => {
      // Được gọi lúc dọn cuộc gọi: trả chế độ âm thanh về bình thường.
      if (!audioSessionStarted) return;
      audioSessionStarted = false;
      InCallManager.stop();
    },
    startRinging: (kind) => {
      if (kind === 'incoming') {
        InCallManager.startRingtone('_DEFAULT_', [0, 800, 1200], 'playback', 30);
      } else {
        startAudioSession('_DTMF_');
      }
    },
    stopRinging: () => {
      InCallManager.stopRingtone();
      InCallManager.stopRingback();
    },
    // Tài xế thường để điện thoại trên giá đỡ khi lái nên mặc định bật loa ngoài.
    speaker: {
      initial: true,
      set: (on) => InCallManager.setForceSpeakerphoneOn(on),
    },
  };
}
