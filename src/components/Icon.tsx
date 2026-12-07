import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName =
  | 'home'
  | 'tv'
  | 'film'
  | 'series'
  | 'heart'
  | 'heartFilled'
  | 'search'
  | 'settings'
  | 'play'
  | 'info'
  | 'back'
  | 'chevronRight'
  | 'chevronDown'
  | 'refresh'
  | 'star'
  | 'close'
  | 'grid'
  | 'list'
  | 'sort'
  | 'up'
  | 'down'
  | 'volume'
  | 'volumeOff'
  | 'user'
  | 'sparkle'
  | 'flame'
  | 'trophy'
  | 'clock'
  | 'eye'
  | 'check'
  | 'expand';

type Props = { name: IconName; size?: number; color?: string; strokeWidth?: number };

export function Icon({ name, size = 22, color = '#fff', strokeWidth = 2 }: Props) {
  const p = { stroke: color, strokeWidth, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const body = (() => {
    switch (name) {
      case 'home':
        return <Path {...p} d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />;
      case 'tv':
        return (
          <>
            <Rect {...p} x={3} y={7} width={18} height={13} rx={2} />
            <Path {...p} d="m8 3 4 4 4-4" />
          </>
        );
      case 'film':
        return (
          <>
            <Rect {...p} x={3} y={3} width={18} height={18} rx={2} />
            <Path {...p} d="M7 3v18M17 3v18M3 8h4M3 12h18M3 16h4M17 8h4M17 16h4" />
          </>
        );
      case 'series':
        return (
          <>
            <Rect {...p} x={3} y={9} width={18} height={12} rx={2} />
            <Path {...p} d="m3 9 2.5-5 15 2.5L19 9M8 4.6l2 4.4M13.5 5.5l2 3.5" />
          </>
        );
      case 'sparkle':
        return <Path {...p} d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z" />;
      case 'flame':
        return <Path {...p} d="M12 21c-4 0-7-2.7-7-6.5 0-3.3 2.4-5.4 3.6-7.5.4 1.6 1.4 2.6 2.4 3C11 6.7 12.6 4.3 15 3c-.4 2.6.6 4.5 2 6.2 1.3 1.5 2 3 2 5.3 0 3.8-3 6.5-7 6.5z" />;
      case 'trophy':
        return <Path {...p} d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8.5 20h7M9.5 17h5v3h-5z" />;
      case 'clock':
        return (
          <>
            <Circle {...p} cx={12} cy={12} r={9} />
            <Path {...p} d="M12 7v5l3 2" />
          </>
        );
      case 'eye':
        return (
          <>
            <Path {...p} d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
            <Circle {...p} cx={12} cy={12} r={3} />
          </>
        );
      case 'check':
        return <Path {...p} d="m5 12.5 4.5 4.5L19 7.5" />;
      case 'expand':
        return <Path {...p} d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />;
      case 'heart':
        return <Path {...p} d="M12 20s-7-4.4-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.6-9 9-9 9z" />;
      case 'heartFilled':
        return <Path {...p} fill={color} d="M12 20s-7-4.4-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.6-9 9-9 9z" />;
      case 'search':
        return (
          <>
            <Circle {...p} cx={11} cy={11} r={7} />
            <Path {...p} d="m20 20-3.5-3.5" />
          </>
        );
      case 'settings':
        return (
          <>
            <Circle {...p} cx={12} cy={12} r={3} />
            <Path
              {...p}
              d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"
            />
          </>
        );
      case 'play':
        return <Path fill={color} d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z" />;
      case 'info':
        return (
          <>
            <Circle {...p} cx={12} cy={12} r={9} />
            <Path {...p} d="M12 11v6M12 7.5v.01" />
          </>
        );
      case 'back':
        return <Path {...p} d="m15 5-7 7 7 7" />;
      case 'chevronRight':
        return <Path {...p} d="m9 5 7 7-7 7" />;
      case 'chevronDown':
        return <Path {...p} d="m5 9 7 7 7-7" />;
      case 'up':
        return <Path {...p} d="m5 15 7-7 7 7" />;
      case 'down':
        return <Path {...p} d="m5 9 7 7 7-7" />;
      case 'volume':
        return (
          <>
            <Path {...p} fill={color} d="M11 5 6 9H3v6h3l5 4z" />
            <Path {...p} d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
          </>
        );
      case 'volumeOff':
        return (
          <>
            <Path {...p} fill={color} d="M11 5 6 9H3v6h3l5 4z" />
            <Path {...p} d="m22 9-6 6M16 9l6 6" />
          </>
        );
      case 'user':
        return (
          <>
            <Circle {...p} cx={12} cy={8} r={4} />
            <Path {...p} d="M4 21a8 8 0 0 1 16 0" />
          </>
        );
      case 'refresh':
        return <Path {...p} d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />;
      case 'star':
        return <Path fill={color} d="m12 2.8 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z" />;
      case 'close':
        return <Path {...p} d="M6 6l12 12M18 6 6 18" />;
      case 'grid':
        return (
          <>
            <Rect {...p} x={4} y={4} width={6.5} height={6.5} rx={1.5} />
            <Rect {...p} x={13.5} y={4} width={6.5} height={6.5} rx={1.5} />
            <Rect {...p} x={4} y={13.5} width={6.5} height={6.5} rx={1.5} />
            <Rect {...p} x={13.5} y={13.5} width={6.5} height={6.5} rx={1.5} />
          </>
        );
      case 'list':
        return <Path {...p} d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />;
      case 'sort':
        return <Path {...p} d="M7 4v16M7 4 3.5 7.5M7 4l3.5 3.5M17 20V4M17 20l-3.5-3.5M17 20l3.5-3.5" />;
    }
  })();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {body}
    </Svg>
  );
}
