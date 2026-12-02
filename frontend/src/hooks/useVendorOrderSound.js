import { useEffect, useRef, useState } from "react";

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
  const [enabled, setEnabled] = useState(false);
  const audio = useRef(null);
  const previous = useRef(null);
  useEffect(() => {
    if (enabled && previous.current != null && pending > previous.current)
      ring(audio.current);
    if (pending != null) previous.current = pending;
  }, [enabled, pending]);
  useEffect(
    () => () => {
      audio.current?.close().catch(() => {});
      audio.current = null;
    },
    [],
  );
  const toggle = async () => {
    if (enabled) {
      setEnabled(false);
      return;
    }
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error("Sound alerts are unavailable in this browser");
    audio.current ||= new Audio();
    await audio.current.resume();
    ring(audio.current);
    setEnabled(true);
  };
  return { enabled, toggle };
}
