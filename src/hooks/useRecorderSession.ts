import {useEffect, useState} from 'react';
import {fetchRecordingSession} from '../services/extensionBridge';
import {subscribeStorageChanges} from '../storage/chromeStorage';
import {IDLE_SESSION, type RecordingSession} from '../types/settings';

export function useRecorderSession() {
  const [session, setSession] = useState<RecordingSession>(IDLE_SESSION);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    let mounted = true;
    fetchRecordingSession().then((s) => {
      if (mounted) setSession(s);
    });

    const unsub = subscribeStorageChanges({
      onSession: (updated) => setSession(updated),
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    const updateTick = () => {
      if (session.status === 'idle' || !session.startedAt) {
        setElapsedSeconds(0);
        return;
      }
      const end = session.status === 'paused' && session.pausedAt ? session.pausedAt : Date.now();
      const ms = Math.max(0, end - session.startedAt - session.accumulatedPausedMs);
      setElapsedSeconds(Math.floor(ms / 1000));
    };

    updateTick();
    if (session.status !== 'recording') return;

    const timer = window.setInterval(updateTick, 500);
    return () => window.clearInterval(timer);
  }, [session]);

  const formattedTime = `${String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')}:${String(
    elapsedSeconds % 60
  ).padStart(2, '0')}`;

  return {session, elapsedSeconds, formattedTime};
}
