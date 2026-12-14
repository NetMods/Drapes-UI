'use client'
import { createContext, useState, ReactNode, use, useEffect, useRef, useCallback } from 'react';

type Props = Record<string, any>;

interface BackgroundContextType {
  props: Props;
  /** The background these props belong to; null before any is loaded. */
  ownerId: number | null;
  /** Replaces every prop with a background's defaults and claims them for it. */
  resetProps: (ownerId: number | null, defaults: Props) => void;
  updateProp: (key: string, value: any) => void;
  /** Sets several props in one render, for values that must change together. */
  updateProps: (changes: Props) => void;
}

const BackgroundContext = createContext<BackgroundContextType | undefined>(undefined);

const isBlobUrl = (value: unknown): value is string =>
  typeof value === 'string' && value.startsWith('blob:');

export function BackgroundProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ ownerId: number | null; props: Props }>({
    ownerId: null,
    props: {},
  });

  const resetProps = useCallback((ownerId: number | null, defaults: Props) => {
    setState({ ownerId, props: defaults });
  }, []);

  const updateProps = useCallback((changes: Props) => {
    setState(prev => ({ ...prev, props: { ...prev.props, ...changes } }));
  }, []);

  const updateProp = useCallback((key: string, value: any) => {
    updateProps({ [key]: value });
  }, [updateProps]);

  // Uploaded files are shown through blob: URLs. They are freed here, once
  // no prop holds them any more (replaced, cleared, or left behind by a
  // switch of background), after the background has moved off them; not by
  // the upload control, which unmounts whenever the settings sidebar closes
  const liveBlobsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const live = new Set(Object.values(state.props).filter(isBlobUrl));
    for (const url of liveBlobsRef.current) {
      if (!live.has(url)) URL.revokeObjectURL(url);
    }
    liveBlobsRef.current = live;
  }, [state.props]);

  return (
    <BackgroundContext value={{ props: state.props, ownerId: state.ownerId, resetProps, updateProp, updateProps }}>
      {children}
    </BackgroundContext>
  );
}

export function useBackgroundProps() {
  const context = use(BackgroundContext);
  if (!context) {
    throw new Error('useBackgroundProps must be used within BackgroundProvider');
  }
  return context;
}
