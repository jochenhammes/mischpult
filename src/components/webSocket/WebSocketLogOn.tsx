import React from 'react';
import { useLocation } from 'react-router-dom';
import { useWebSocket } from '../../context/WebSocketContext';
import { WebSocketDialog } from './WebSocketDialog';
import { LiveAutoConnect } from './LiveAutoConnect';
import { usePFLMixManager } from '../../hooks/usePFLMixManager';

export const WebSocketLogOn = ({ children }: { children: React.ReactNode }) => {
  const { isConnected } = useWebSocket();
  const isLive = useLocation().pathname === '/live';
  usePFLMixManager();

  return (
    <div className="text-white text-2xl ">
      {!isConnected && (isLive ? <LiveAutoConnect /> : <WebSocketDialog />)}
      <div
        className={`${!isConnected ? 'pointer-events-none fixed w-full h-full bg-black opacity-80 z-30' : 'bg-zinc-900 min-h-screen flex'}`}
      >
        {children}
      </div>
    </div>
  );
};
