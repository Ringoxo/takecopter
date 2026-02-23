/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useRef, useState } from 'react';
import type { ReactNode } from 'react';

export interface CanvasControl {
  fitView: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  setZoom: (zoom: number) => void;
  registerFlowInstance: (instance: {
    fitView: (opts?: { padding?: number; minZoom?: number; maxZoom?: number }) => void;
    zoomIn: (opts?: { duration?: number }) => void;
    zoomOut: (opts?: { duration?: number }) => void;
    setViewport: (viewport: { x: number; y: number; zoom: number }) => void;
    getViewport: () => { x: number; y: number; zoom: number };
  }) => void;
  unregisterFlowInstance: () => void;
}

const CanvasControlContext = createContext<CanvasControl | null>(null);

export function useCanvasControl(): CanvasControl {
  const context = useContext(CanvasControlContext);
  if (!context) {
    throw new Error('useCanvasControl must be used within CanvasControlProvider');
  }
  return context;
}

export function useCanvasControlOptional(): CanvasControl | null {
  return useContext(CanvasControlContext);
}

export interface CanvasControlProviderProps {
  children: ReactNode;
}

export function CanvasControlProvider({ children }: CanvasControlProviderProps) {
  const flowInstanceRef = useRef<Parameters<CanvasControl['registerFlowInstance']>[0] | null>(null);
  const [, forceUpdate] = useState(0);

  const registerFlowInstance = useCallback((instance: Parameters<CanvasControl['registerFlowInstance']>[0]) => {
    flowInstanceRef.current = instance;
    forceUpdate((n) => n + 1);
  }, []);

  const unregisterFlowInstance = useCallback(() => {
    flowInstanceRef.current = null;
    forceUpdate((n) => n + 1);
  }, []);

  const fitView = useCallback(() => {
    flowInstanceRef.current?.fitView({ padding: 0.2, minZoom: 0.25, maxZoom: 1 });
  }, []);

  const zoomIn = useCallback(() => {
    flowInstanceRef.current?.zoomIn({ duration: 200 });
  }, []);

  const zoomOut = useCallback(() => {
    flowInstanceRef.current?.zoomOut({ duration: 200 });
  }, []);

  const setZoom = useCallback((zoom: number) => {
    const current = flowInstanceRef.current?.getViewport();
    if (current) {
      flowInstanceRef.current?.setViewport({ ...current, zoom });
    }
  }, []);

  const value: CanvasControl = {
    fitView,
    zoomIn,
    zoomOut,
    setZoom,
    registerFlowInstance,
    unregisterFlowInstance,
  };

  return (
    <CanvasControlContext.Provider value={value}>
      {children}
    </CanvasControlContext.Provider>
  );
}
