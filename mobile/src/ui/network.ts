// Device network state for the offline banner and sync badge (presentation only: it never gates, saves or uploads anything).
import { useEffect, useState } from 'react';

type NetworkModule = typeof import('expo-network');

function load(): NetworkModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-network') as NetworkModule;
  } catch {
    return null;
  }
}

/**
 * True when the phone reports no connection. Unknown (no module, web, still checking) counts as online, so the banner never
 * claims the phone is offline without the phone saying so.
 */
export function useIsOffline(): boolean {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const Network = load();
    if (!Network) return undefined;
    let active = true;
    const apply = (s: { isConnected?: boolean | null; isInternetReachable?: boolean | null }) => {
      if (!active) return;
      setOffline(s.isConnected === false || s.isInternetReachable === false);
    };
    Network.getNetworkStateAsync().then(apply).catch(() => undefined);
    let sub: { remove: () => void } | undefined;
    try {
      sub = Network.addNetworkStateListener(apply);
    } catch {
      sub = undefined;
    }
    return () => {
      active = false;
      sub?.remove();
    };
  }, []);
  return offline;
}
