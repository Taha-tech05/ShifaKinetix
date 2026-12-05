// expo-network stand-in for jest: the phone reports a connection, so no offline banner shows unless a test forces it.
export const getNetworkStateAsync = async () => ({ isConnected: true, isInternetReachable: true, type: 'WIFI' });
export const addNetworkStateListener = (_cb: (s: unknown) => void) => ({ remove: () => undefined });
export const useNetworkState = () => ({ isConnected: true, isInternetReachable: true, type: 'WIFI' });
