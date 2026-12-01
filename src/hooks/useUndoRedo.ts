import {useCallback, useRef, useState} from 'react';

export function useUndoRedo<T>(initialValue: T, maxHistory = 40) {
  const [present, setPresent] = useState<T>(initialValue);
  const pastRef = useRef<T[]>([]);
  const futureRef = useRef<T[]>([]);
  const [, setVersion] = useState(0);

  const reset = useCallback((value: T) => {
    pastRef.current = [];
    futureRef.current = [];
    setPresent(value);
    setVersion((v) => v + 1);
  }, []);

  const set = useCallback(
    (updater: T | ((prev: T) => T), recordHistory = true) => {
      setPresent((prev) => {
        const next = typeof updater === 'function' ? (updater as (p: T) => T)(prev) : updater;
        if (recordHistory && next !== prev) {
          pastRef.current = [...pastRef.current.slice(-(maxHistory - 1)), prev];
          futureRef.current = [];
          setVersion((v) => v + 1);
        }
        return next;
      });
    },
    [maxHistory]
  );

  const undo = useCallback(() => {
    if (pastRef.current.length === 0) return;
    setPresent((current) => {
      const previous = pastRef.current[pastRef.current.length - 1];
      pastRef.current = pastRef.current.slice(0, -1);
      futureRef.current = [current, ...futureRef.current];
      setVersion((v) => v + 1);
      return previous;
    });
  }, []);

  const redo = useCallback(() => {
    if (futureRef.current.length === 0) return;
    setPresent((current) => {
      const next = futureRef.current[0];
      futureRef.current = futureRef.current.slice(1);
      pastRef.current = [...pastRef.current, current];
      setVersion((v) => v + 1);
      return next;
    });
  }, []);

  return {
    state: present,
    set,
    reset,
    undo,
    redo,
    canUndo: pastRef.current.length > 0,
    canRedo: futureRef.current.length > 0,
  };
}
