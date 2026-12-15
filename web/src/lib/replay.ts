import { useCallback, useEffect, useRef, useState } from "react";
import type { LogRecord, Recording, Status, StreamMessage } from "./recording";
import { useConsole } from "../store";

export interface Replay {
  t: number;
  duration: number;
  playing: boolean;
  speed: number;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  seek: (t: number) => void;
  setSpeed: (speed: number) => void;
  restart: () => void;
}

export function useReplayEngine(
  recording: Recording | null,
  options?: { startAtEnd?: boolean; playToken?: number },
): Replay {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const indexRef = useRef(0);
  const tRef = useRef(0);
  const frameRef = useRef<number | null>(null);
  const lastRef = useRef<number | null>(null);
  const duration = recording?.duration ?? 0;

  const apply = useCallback((message: StreamMessage) => {
    const store = useConsole.getState();
    if (message.type === "status") {
      store.setStatus(message.data as Status, Date.now());
    } else {
      store.addLog({ ...(message.data as LogRecord), raw: message.raw });
    }
  }, []);

  const resetTo = useCallback(
    (target: number) => {
      if (!recording) return;
      const store = useConsole.getState();
      store.reset({ keepMeta: true });
      let index = 0;
      while (index < recording.messages.length && recording.messages[index].t <= target) {
        apply(recording.messages[index]);
        index += 1;
      }
      indexRef.current = index;
      tRef.current = target;
      setT(target);
    },
    [apply, recording],
  );

  const seek = useCallback(
    (target: number) => {
      if (!recording) return;
      const clamped = Math.max(0, Math.min(recording.duration, target));
      resetTo(clamped);
    },
    [recording, resetTo],
  );

  const play = useCallback(() => {
    if (!recording) return;
    if (tRef.current >= recording.duration - 1) {
      resetTo(0);
    }
    lastRef.current = null;
    setPlaying(true);
  }, [recording, resetTo]);

  const pause = useCallback(() => setPlaying(false), []);
  const toggle = useCallback(() => {
    if (playing) setPlaying(false);
    else play();
  }, [play, playing]);
  const restart = useCallback(() => {
    if (!recording) return;
    resetTo(0);
    lastRef.current = null;
    setPlaying(true);
  }, [recording, resetTo]);

  useEffect(() => {
    if (!recording) return;
    const store = useConsole.getState();
    store.setSource(recording.meta.source, recording.meta.source_label);
    store.setConnection("replay");
    store.setMeta(recording.meta);
    store.setScenario(recording.meta.scenario);
    store.setChain("unchecked", "Not verified");
    resetTo(options?.startAtEnd ? recording.duration : 0);
    setPlaying(!options?.startAtEnd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording?.meta.recorded_at, recording?.meta.scenario]);

  useEffect(() => {
    if (options?.playToken && options.playToken > 0) {
      restart();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options?.playToken]);

  useEffect(() => {
    if (!recording || !playing) {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      lastRef.current = null;
      return;
    }
    const step = (now: number) => {
      if (lastRef.current === null) lastRef.current = now;
      const delta = now - lastRef.current;
      lastRef.current = now;
      const next = Math.min(recording.duration, tRef.current + delta * speed);
      let index = indexRef.current;
      while (index < recording.messages.length && recording.messages[index].t <= next) {
        apply(recording.messages[index]);
        index += 1;
      }
      indexRef.current = index;
      tRef.current = next;
      setT(next);
      if (next >= recording.duration) {
        setPlaying(false);
        return;
      }
      frameRef.current = requestAnimationFrame(step);
    };
    frameRef.current = requestAnimationFrame(step);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      lastRef.current = null;
    };
  }, [apply, playing, recording, speed]);

  return { t, duration, playing, speed, play, pause, toggle, seek, setSpeed, restart };
}
