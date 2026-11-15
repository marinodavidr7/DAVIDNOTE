import React, { useEffect, useRef, useState } from 'react';
import 'boopface';
import { SKIN_NAMES } from 'boopface';

// Declaración para JSX en React 19
declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'boop-face': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        size?: number | string;
        color?: string;
        skin?: string | number;
        'auto-sleep'?: number | string;
        'wake-on'?: string;
        motion?: string;
        'press-squeeze'?: boolean | string;
        'antenna-drag'?: boolean | string;
      };
    }
  }
}

declare global {
  namespace JSX {
    interface IntrinsicElements {
      'boop-face': any;
    }
  }
}

export type BoopAction =
  | 'idle'
  | 'bored'
  | 'waiting'
  | 'waiting-spin'
  | 'waiting-wrap'
  | 'waiting-wave'
  | 'input'
  | 'affirm'
  | 'success'
  | 'failure'
  | 'wary'
  | 'inspect'
  | 'angry'
  | 'refuse'
  | 'surprise'
  | 'love'
  | 'random'
  | 'sleep'
  | 'wake';

export interface BoopFaceAvatarProps {
  size?: number;
  skin?: string | number;
  color?: string;
  action?: BoopAction | null;
  isWaiting?: boolean;
  waitingVariant?: 'spin' | 'wrap' | 'wave';
  interactive?: boolean;
  autoReactOnClick?: boolean;
  className?: string;
  onClick?: (e: React.MouseEvent) => void;
  title?: string;
}

/**
 * Genera un skin numérico determinista de BoopFace (de los 188 disponibles)
 * basado en el ID o nombre del cliente. Cada cliente tiene un avatar único y consistente.
 */
export function getClientBoopSkin(clienteIdOrName: string | number): string {
  const str = String(clienteIdOrName || 'cliente-colmapp').trim();
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  const index = Math.abs(hash) % SKIN_NAMES.length;
  return SKIN_NAMES[index] || '701';
}

export const BoopFaceAvatar: React.FC<BoopFaceAvatarProps> = ({
  size = 64,
  skin,
  color,
  action,
  isWaiting = false,
  waitingVariant = 'wave',
  interactive = true,
  autoReactOnClick = true,
  className = '',
  onClick,
  title
}) => {
  const faceRef = useRef<any>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Manejo de skin
  useEffect(() => {
    if (!faceRef.current) return;
    try {
      if (skin) {
        faceRef.current.setSkin?.(skin);
      } else {
        faceRef.current.setSkin?.(null);
      }
    } catch {
      // Ignorar si el componente aún no inicializa el painter
    }
  }, [skin]);

  // Manejo de interacción de puntero y antenas
  useEffect(() => {
    if (!faceRef.current) return;
    try {
      faceRef.current.setPointerFollow?.(interactive);
      faceRef.current.setPressSqueeze?.(interactive);
      faceRef.current.setAntennaDrag?.(interactive);
    } catch {}
  }, [interactive]);

  // Manejo de estado de espera (waiting)
  useEffect(() => {
    if (!faceRef.current) return;
    try {
      if (isWaiting) {
        faceRef.current.startWaiting?.({ variant: waitingVariant });
      } else {
        faceRef.current.stopWaiting?.();
      }
    } catch {}
  }, [isWaiting, waitingVariant]);

  // Manejo de acciones / emociones
  useEffect(() => {
    if (!faceRef.current || !action) return;
    try {
      faceRef.current.play?.(action);
    } catch {}
  }, [action]);

  const handleClick = (e: React.MouseEvent) => {
    if (autoReactOnClick && faceRef.current) {
      try {
        const reactions: BoopAction[] = ['love', 'surprise', 'affirm', 'random', 'inspect'];
        const randomReaction = reactions[Math.floor(Math.random() * reactions.length)];
        faceRef.current.play?.(randomReaction);
      } catch {}
    }
    onClick?.(e);
  };

  if (!mounted) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-full bg-slate-200/60 animate-pulse ${className}`}
      />
    );
  }

  return (
    <div
      onClick={handleClick}
      title={title || 'Avatar Interactivo BoopFace'}
      className={`inline-flex items-center justify-center select-none ${interactive ? 'cursor-pointer' : ''} ${className}`}
      style={{ width: size, height: size, overflow: 'visible' }}
    >
      <boop-face
        ref={faceRef}
        size={size}
        skin={skin}
        color={color}
        auto-sleep={interactive ? 45000 : 0}
        wake-on="activity"
        motion="auto"
        press-squeeze={interactive}
        antenna-drag={interactive}
        style={{ width: size, height: size, display: 'block' }}
      />
    </div>
  );
};
