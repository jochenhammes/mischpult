import { useEffect, useRef } from 'react';
import { useWebSocket } from '../../context/WebSocketContext';
import Loader from '../ui/loader/Loader';

const WS_URL =
  process.env.REACT_APP_WS_URL || `ws://${window.location.hostname}:8080`;

const RETRY_MS = 1000;

// Replaces the connection dialog in the live view: connects without any input
// and keeps retrying until the backend is reachable again
export const LiveAutoConnect = () => {
  const { connect, wsUrl } = useWebSocket();
  // connect is a new function on every render of the provider
  const connectRef = useRef(connect);
  connectRef.current = connect;

  // wsUrl is only set while an attempt is running or a connection is open
  useEffect(() => {
    if (wsUrl) return;
    const timer = setTimeout(() => connectRef.current(WS_URL), RETRY_MS);
    return () => clearTimeout(timer);
  }, [wsUrl]);

  return (
    <div
      role="status"
      className="fixed inset-0 z-50 m-auto flex h-fit w-fit flex-col items-center gap-4 rounded-lg border-2 border-border-bg bg-modal-bg p-8 text-white"
    >
      <Loader />
      <p className="text-xl">Connecting to mixer…</p>
      <p className="text-sm text-gray-400">{WS_URL}</p>
    </div>
  );
};
