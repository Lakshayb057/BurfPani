import type { TypedGameSocket } from '../services/socketClient';
import { apiClient } from '../services/apiClient';

export interface VoicePeerStatus {
  muted: boolean;
  speaking: boolean;
}

export interface VoiceStateSnapshot {
  micMuted: boolean;
  speakerEnabled: boolean;
  micError: string | null;
  localSpeaking: boolean;
  peerStates: Record<string, VoicePeerStatus>;
  mutedPeerIds: Record<string, boolean>;
}

/**
 * WebRTC Peer-to-Peer Voice Chat Manager ("Talk Mode") for active in-arena matches.
 * Uses Socket.IO for signaling and STUN/TURN from /api/voice/ice-servers.
 */
export class VoiceChatManager {
  private peers = new Map<string, RTCPeerConnection>();
  private remoteAudio = new Map<string, HTMLAudioElement>();
  private iceServers: RTCIceServer[] = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ];
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private speakingTimer: number | null = null;

  private micMuted = true;
  private speakerEnabled = true;
  private localSpeaking = false;
  private micError: string | null = null;
  private peerStates: Record<string, VoicePeerStatus> = {};
  private mutedPeerIds: Record<string, boolean> = {};
  private destroyed = false;

  constructor(
    private readonly socket: TypedGameSocket,
    private readonly roomCode: string,
    private readonly localUserId: string,
    private readonly onUpdate: (state: VoiceStateSnapshot) => void,
  ) {}

  async start(): Promise<void> {
    try {
      const res = await apiClient.getVoiceIceServers();
      if (Array.isArray(res.iceServers) && res.iceServers.length > 0) {
        this.iceServers = res.iceServers;
      }
    } catch {
      // Fallback to default public STUN servers
    }

    if (this.destroyed) return;

    this.socket.on('voice:peer_joined', this.handlePeerJoined);
    this.socket.on('voice:peer_left', this.handlePeerLeft);
    this.socket.on('voice:offer', this.handleOffer);
    this.socket.on('voice:answer', this.handleAnswer);
    this.socket.on('voice:ice', this.handleIce);
    this.socket.on('voice:peer_state', this.handlePeerState);

    this.socket.emit('voice:join', { roomCode: this.roomCode }, (ack) => {
      if (!ack.ok || this.destroyed) return;
      for (const peer of ack.peers) {
        if (peer.userId !== this.localUserId) {
          void this.initiateConnection(peer.userId);
        }
      }
    });

    this.emitSnapshot();
  }

  async toggleMic(): Promise<void> {
    if (this.micMuted) {
      if (!this.localStream) {
        try {
          if (!navigator.mediaDevices?.getUserMedia) {
            this.micError = 'Microphone requires HTTPS or localhost browser support.';
            this.emitSnapshot();
            return;
          }
          this.localStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
          this.micError = null;
          this.attachLocalStreamToPeers();
          this.startLocalSpeakingDetector();
        } catch (err) {
          this.micError =
            err instanceof Error ? err.message : 'Microphone permission denied.';
          this.emitSnapshot();
          return;
        }
      }
      this.micMuted = false;
      for (const track of this.localStream.getAudioTracks()) {
        track.enabled = true;
      }
    } else {
      this.micMuted = true;
      this.localSpeaking = false;
      if (this.localStream) {
        for (const track of this.localStream.getAudioTracks()) {
          track.enabled = false;
        }
      }
    }

    this.socket.emit('voice:state', {
      muted: this.micMuted,
      speaking: this.localSpeaking,
    });
    this.emitSnapshot();
  }

  toggleSpeaker(): void {
    this.speakerEnabled = !this.speakerEnabled;
    for (const [peerId, audio] of this.remoteAudio.entries()) {
      audio.muted = !this.speakerEnabled || Boolean(this.mutedPeerIds[peerId]);
    }
    this.emitSnapshot();
  }

  togglePeerMute(peerUserId: string): void {
    if (peerUserId === this.localUserId) return;
    this.mutedPeerIds = {
      ...this.mutedPeerIds,
      [peerUserId]: !this.mutedPeerIds[peerUserId],
    };
    const audio = this.remoteAudio.get(peerUserId);
    if (audio) {
      audio.muted = !this.speakerEnabled || Boolean(this.mutedPeerIds[peerUserId]);
    }
    this.emitSnapshot();
  }

  destroy(): void {
    this.destroyed = true;
    if (this.speakingTimer !== null) {
      window.clearInterval(this.speakingTimer);
      this.speakingTimer = null;
    }
    this.socket.off('voice:peer_joined', this.handlePeerJoined);
    this.socket.off('voice:peer_left', this.handlePeerLeft);
    this.socket.off('voice:offer', this.handleOffer);
    this.socket.off('voice:answer', this.handleAnswer);
    this.socket.off('voice:ice', this.handleIce);
    this.socket.off('voice:peer_state', this.handlePeerState);
    this.socket.emit('voice:leave', { roomCode: this.roomCode });

    for (const pc of this.peers.values()) {
      pc.close();
    }
    this.peers.clear();

    for (const audio of this.remoteAudio.values()) {
      audio.pause();
      audio.srcObject = null;
      audio.remove();
    }
    this.remoteAudio.clear();

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
      this.localStream = null;
    }

    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }

  private emitSnapshot(): void {
    this.onUpdate({
      micMuted: this.micMuted,
      speakerEnabled: this.speakerEnabled,
      micError: this.micError,
      localSpeaking: this.localSpeaking,
      peerStates: { ...this.peerStates },
      mutedPeerIds: { ...this.mutedPeerIds },
    });
  }

  private getOrCreatePeer(peerUserId: string): RTCPeerConnection {
    const existing = this.peers.get(peerUserId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    this.peers.set(peerUserId, pc);

    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate && !this.destroyed) {
        this.socket.emit('voice:ice', {
          targetUserId: peerUserId,
          candidate: ev.candidate.toJSON(),
        });
      }
    };

    pc.ontrack = (ev) => {
      if (this.destroyed) return;
      const stream = ev.streams[0] ?? new MediaStream([ev.track]);
      let audio = this.remoteAudio.get(peerUserId);
      if (!audio) {
        audio = document.createElement('audio');
        audio.autoplay = true;
        audio.setAttribute('playsinline', 'true');
        audio.style.display = 'none';
        document.body.appendChild(audio);
        this.remoteAudio.set(peerUserId, audio);
      }
      audio.srcObject = stream;
      audio.muted = !this.speakerEnabled || Boolean(this.mutedPeerIds[peerUserId]);
      void audio.play().catch(() => {});
    };

    return pc;
  }

  private async initiateConnection(peerUserId: string): Promise<void> {
    const pc = this.getOrCreatePeer(peerUserId);
    try {
      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      await pc.setLocalDescription(offer);
      if (pc.localDescription && !this.destroyed) {
        this.socket.emit('voice:offer', {
          targetUserId: peerUserId,
          sdp: pc.localDescription.toJSON(),
        });
      }
    } catch {
      // Ignore transient negotiation race
    }
  }

  private attachLocalStreamToPeers(): void {
    if (!this.localStream) return;
    for (const [peerUserId, pc] of this.peers.entries()) {
      const senders = pc.getSenders();
      for (const track of this.localStream.getAudioTracks()) {
        const hasTrack = senders.some((s) => s.track?.id === track.id);
        if (!hasTrack) {
          pc.addTrack(track, this.localStream);
        }
      }
      void this.initiateConnection(peerUserId);
    }
  }

  private startLocalSpeakingDetector(): void {
    if (!this.localStream || this.speakingTimer !== null) return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      this.audioCtx = ctx;
      const source = ctx.createMediaStreamSource(this.localStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      this.speakingTimer = window.setInterval(() => {
        if (this.destroyed) return;
        if (this.micMuted) {
          if (this.localSpeaking) {
            this.localSpeaking = false;
            this.socket.emit('voice:state', { muted: true, speaking: false });
            this.emitSnapshot();
          }
          return;
        }
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        const nowSpeaking = avg > 16;
        if (nowSpeaking !== this.localSpeaking) {
          this.localSpeaking = nowSpeaking;
          this.socket.emit('voice:state', { muted: false, speaking: nowSpeaking });
          this.emitSnapshot();
        }
      }, 150);
    } catch {
      // Ignore analyser unsupported
    }
  }

  private handlePeerJoined = ({ userId }: { userId: string; username: string }) => {
    if (userId === this.localUserId || this.destroyed) return;
    if (this.localUserId < userId) {
      void this.initiateConnection(userId);
    }
  };

  private handlePeerLeft = ({ userId }: { userId: string }) => {
    const pc = this.peers.get(userId);
    if (pc) {
      pc.close();
      this.peers.delete(userId);
    }
    const audio = this.remoteAudio.get(userId);
    if (audio) {
      audio.pause();
      audio.srcObject = null;
      audio.remove();
      this.remoteAudio.delete(userId);
    }
    if (this.peerStates[userId]) {
      const next = { ...this.peerStates };
      delete next[userId];
      this.peerStates = next;
      this.emitSnapshot();
    }
  };

  private handleOffer = async ({ fromUserId, sdp }: { fromUserId: string; sdp: unknown }) => {
    if (this.destroyed || fromUserId === this.localUserId) return;
    const pc = this.getOrCreatePeer(fromUserId);
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(sdp as RTCSessionDescriptionInit));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      if (pc.localDescription && !this.destroyed) {
        this.socket.emit('voice:answer', {
          targetUserId: fromUserId,
          sdp: pc.localDescription.toJSON(),
        });
      }
    } catch {
      // Ignore invalid offer
    }
  };

  private handleAnswer = async ({ fromUserId, sdp }: { fromUserId: string; sdp: unknown }) => {
    if (this.destroyed) return;
    const pc = this.peers.get(fromUserId);
    if (!pc) return;
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(sdp as RTCSessionDescriptionInit));
    } catch {
      // Ignore invalid answer
    }
  };

  private handleIce = async ({ fromUserId, candidate }: { fromUserId: string; candidate: unknown }) => {
    if (this.destroyed) return;
    const pc = this.peers.get(fromUserId);
    if (!pc) return;
    try {
      await pc.addIceCandidate(new RTCIceCandidate(candidate as RTCIceCandidateInit));
    } catch {
      // Ignore transient ICE error
    }
  };

  private handlePeerState = ({
    userId,
    muted,
    speaking,
  }: {
    userId: string;
    muted: boolean;
    speaking: boolean;
  }) => {
    this.peerStates = {
      ...this.peerStates,
      [userId]: { muted, speaking },
    };
    this.emitSnapshot();
  };
}
