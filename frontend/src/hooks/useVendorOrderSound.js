import { usePreferences } from './usePreferences';
import { useEffect, useRef } from "react";

function ring(context) {
  if (!context || context.state !== "running") return;
  for (const [frequency, delay] of [
    [880, 0],
    [1100, 0.18],
  ]) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.15, context.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      context.currentTime + delay + 0.35,
    );
    oscillator.start(context.currentTime + delay);
    oscillator.stop(context.currentTime + delay + 0.4);
  }
}

export function useVendorOrderSound(pending) {
  const { sound: enabled, update } = usePreferences();
  const audio = useRef(null);
  const pendingNow = Number(pending) > 0;
  useEffect(() => {
    if (!enabled) return;
    // A remembered preference still needs a fresh browser gesture after reload.
    const unlock = () => {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio || audio.current?.state === 'running') return;
      audio.current ||= new Audio();
      audio.current.resume().then(() => {
        if (pendingNow) ring(audio.current);
      }).catch(() => {});
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    if (pendingNow) ring(audio.current);
    const timer = pendingNow ? setInterval(() => ring(audio.current), 6500) : null;
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      clearInterval(timer);
    };
  }, [enabled, pendingNow]);
  useEffect(() => () => {
    audio.current?.close().catch(() => {});
    audio.current = null;
  }, []);
  const toggle = async () => {
    if (enabled) {
      update({ sound: false });
      return;
    }
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error('Sound alerts are unavailable in this browser');
    audio.current ||= new Audio();
    await audio.current.resume();
    if (!pendingNow) ring(audio.current);
    update({ sound: true });
  };
  return { enabled, toggle };
}
