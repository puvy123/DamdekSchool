import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../api/client';

const OfflineContext = createContext(null);
const QUEUE_KEY = 'salasmart_offline_queue';

function readQueue() {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
  } catch {
    return [];
  }
}

export function OfflineProvider({ children }) {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [queue, setQueue] = useState(readQueue);
  const [syncing, setSyncing] = useState(false);

  const persistQueue = (next) => {
    setQueue(next);
    localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  };

  const enqueueAction = useCallback((label, method, endpoint, body) => {
    const item = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      label,
      method,
      endpoint,
      body,
      createdAt: new Date().toISOString(),
    };
    const next = [...readQueue(), item];
    persistQueue(next);
    return item;
  }, []);

  const syncQueue = useCallback(async () => {
    const current = readQueue();
    if (!current.length || !navigator.onLine) return { synced: 0, failed: 0 };
    setSyncing(true);
    let synced = 0;
    const remaining = [];
    for (const item of current) {
      try {
        await api[item.method.toLowerCase()](item.endpoint, item.body);
        synced++;
      } catch {
        remaining.push(item);
      }
    }
    persistQueue(remaining);
    setSyncing(false);
    return { synced, failed: remaining.length };
  }, []);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      syncQueue();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [syncQueue]);

  return (
    <OfflineContext.Provider
      value={{
        isOnline,
        queue,
        syncing,
        enqueueAction,
        syncQueue,
        clearQueue: () => persistQueue([]),
      }}
    >
      {children}
    </OfflineContext.Provider>
  );
}

export function useOffline() {
  return useContext(OfflineContext);
}
