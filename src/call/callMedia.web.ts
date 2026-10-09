import type { CallMedia, MediaStreamLike, PeerConnectionLike } from './callClient';

/**
 * Bản web của app tài xế (expo start --web): dùng WebRTC sẵn có của trình
 * duyệt, chuông tổng hợp bằng WebAudio. Trình duyệt chỉ cho micro trên
 * localhost/HTTPS và không đổi được loa nên không có `speaker`.
 */
class Ringer {
  private context: AudioContext | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  start(kind: 'incoming' | 'outgoing') {
    this.stop();
    try {
      this.context = new AudioContext();
      void this.context.resume().catch(() => undefined);
    } catch {
      return;
    }
    const play = () => {
      if (kind === 'incoming') {
        this.beep(880, 0, 0.35);
        this.beep(880, 0.5, 0.35);
      } else {
        this.beep(425, 0, 1);
      }
    };
    play();
    this.timer = setInterval(play, kind === 'incoming' ? 2_000 : 4_000);
  }

  stop() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    void this.context?.close().catch(() => undefined);
    this.context = null;
  }

  private beep(frequency: number, delay: number, duration: number) {
    const context = this.context;
    if (!context) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = frequency;
    const start = context.currentTime + delay;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.2, start + 0.02);
    gain.gain.setValueAtTime(0.2, start + duration - 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration);
  }
}

export function createCallMedia(): CallMedia {
  const ringer = new Ringer();
  let remoteAudio: HTMLAudioElement | null = null;

  return {
    createPeerConnection: (iceServers) =>
      new RTCPeerConnection({ iceServers }) as unknown as PeerConnectionLike,
    getMicrophone: async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('getUserMedia unavailable');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      return stream as unknown as MediaStreamLike;
    },
    playRemote: (stream) => {
      if (!remoteAudio) {
        remoteAudio = new Audio();
        remoteAudio.autoplay = true;
      }
      remoteAudio.srcObject = stream as MediaStream;
      void remoteAudio.play().catch(() => undefined);
    },
    stopRemote: () => {
      if (!remoteAudio) return;
      remoteAudio.pause();
      remoteAudio.srcObject = null;
    },
    startRinging: (kind) => ringer.start(kind),
    stopRinging: () => ringer.stop(),
  };
}
