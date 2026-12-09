import { useEffect, useRef, useState } from 'react';
import type { GameStateSnapshot } from '@barf-pani/shared';
import { getSocket } from '../services/socketClient';

export type NetworkQuality = 'good' | 'fair' | 'poor';

export interface NetworkStats {
  pingMs: number;
  quality: NetworkQuality;
  rxKBps: number;
  downlinkMbps: number | null;
  connected: boolean;
}

function getDownlinkMbps(): number | null {
  if (typeof navigator === 'undefined') return null;
  const conn = (navigator as Navigator & { connection?: { downlink?: number } }).connection;
  return typeof conn?.downlink === 'number' && conn.downlink > 0
    ? Number(conn.downlink.toFixed(1))
    : null;
}

export function useNetworkStats(snapshot: GameStateSnapshot | null): NetworkStats {
  const [pingMs, setPingMs] = useState<number>(25);
  const [rxKBps, setRxKBps] = useState<number>(0);
  const [downlinkMbps, setDownlinkMbps] = useState<number | null>(() => getDownlinkMbps());
  const [connected, setConnected] = useState<boolean>(() => Boolean(getSocket()?.connected));

  const bytesAccumRef = useRef(0);
  const lastSnapTickRef = useRef(-1);

  useEffect(() => {
    if (!snapshot || snapshot.tick === lastSnapTickRef.current) return;
    lastSnapTickRef.current = snapshot.tick;
    // Estimate received snapshot payload size cleanly
    bytesAccumRef.current += 160 + snapshot.players.length * 145;
  }, [snapshot]);

  useEffect(() => {
    const samplePing = () => {
      const sock = getSocket();
      if (!sock || !sock.connected) {
        setConnected(false);
        return;
      }
      setConnected(true);
      const sentAt = performance.now();
      sock.emit('player:heartbeat', { clientTime: Date.now() }, () => {
        const rtt = Math.max(1, Math.round(performance.now() - sentAt));
        setPingMs((prev) => Math.round(prev * 0.65 + rtt * 0.35));
      });
    };

    samplePing();
    const pingTimer = window.setInterval(samplePing, 1500);
    const speedTimer = window.setInterval(() => {
      const bytes = bytesAccumRef.current;
      bytesAccumRef.current = 0;
      setRxKBps(Number((bytes / 1024).toFixed(1)));
      setDownlinkMbps(getDownlinkMbps());
    }, 1000);

    return () => {
      window.clearInterval(pingTimer);
      window.clearInterval(speedTimer);
    };
  }, []);

  const quality: NetworkQuality = !connected
    ? 'poor'
    : pingMs <= 80
      ? 'good'
      : pingMs <= 160
        ? 'fair'
        : 'poor';

  return {
    pingMs,
    quality,
    rxKBps,
    downlinkMbps,
    connected,
  };
}
