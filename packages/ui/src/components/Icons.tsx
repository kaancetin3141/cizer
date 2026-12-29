// Basit çizgi ikonları (harici bağımlılık yok)
import React from 'react';

export type IconName =
  | 'select' | 'line' | 'polyline' | 'rect' | 'circle' | 'arc' | 'text' | 'dim' | 'dimAng'
  | 'move' | 'copy' | 'rotate' | 'scale' | 'offset' | 'trim' | 'erase' | 'undo' | 'redo'
  | 'wall' | 'slab' | 'roof' | 'box' | 'cylinder' | 'prism' | 'pushpull'
  | 'layers' | 'eye' | 'eyeOff' | 'lock' | 'unlock' | 'plus' | 'trash' | 'close' | 'menu'
  | 'sun' | 'moon' | 'grid' | 'snap' | 'ortho' | 'fit' | 'file' | 'open' | 'save'
  | 'mirror' | 'furniture'
  | 'export' | 'import' | 'camera' | 'cameraOrtho' | 'wire' | 'shaded' | 'realistic'
  | 'plan' | 'front' | 'section' | 'iso' | 'settings' | 'info' | 'panel' | 'logo';

const P: Record<IconName, React.ReactNode> = {
  select: <path d="M5 3l14 8-6.5 1.5L10 19z" />,
  line: <path d="M4 20L20 4" />,
  polyline: <path d="M3 17l6-10 6 6 6-8" />,
  rect: <rect x="4" y="6" width="16" height="12" rx="0" />,
  circle: <circle cx="12" cy="12" r="8" />,
  arc: <path d="M4 16a10 10 0 0 1 16 0" />,
  text: <path d="M5 5h14M12 5v14" />,
  dim: <path d="M4 9v6M20 9v6M4 12h16M6 10l-2 2 2 2M18 10l2 2-2 2" />,
  dimAng: <path d="M4 19L12 5l8 14M8 19a9 9 0 0 1 4-7" />,
  move: <path d="M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5" />,
  copy: <path d="M8 8h12v12H8zM4 16V4h12" />,
  rotate: <path d="M20 12a8 8 0 1 1-8-8M20 4v5h-5" />,
  scale: <path d="M4 20V10M4 20h10M6 18L18 6M18 6h-5M18 6v5" />,
  offset: <path d="M6 4c6 2 6 14 0 16M13 4c6 2 6 14 0 16" />,
  trim: <path d="M4 6l16 12M4 18L20 6M9 12l6 0" />,
  erase: <path d="M5 5l14 14M19 5L5 19" />,
  mirror: <path d="M12 3v3M12 9v3M12 15v3M12 20v1M9 7L3 18h6zM15 7l6 11h-6z" />,
  furniture: <path d="M5 11V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4M3 12a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v6H3zM6 18v2M18 18v2" />,
  undo: <path d="M8 5L4 9l4 4M4 9h9a5 5 0 0 1 0 10h-3" />,
  redo: <path d="M16 5l4 4-4 4M20 9h-9a5 5 0 0 0 0 10h3" />,
  wall: <path d="M3 8h18M3 16h18M3 8v8M21 8v8M9 8v8M15 8v8" />,
  slab: <path d="M12 4l8 4-8 4-8-4zM4 8v6l8 4 8-4V8" />,
  roof: <path d="M3 16L12 5l9 11M7 16V9M17 16V9" />,
  box: <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 3v9m0 0l8-4.5M12 12L4 7.5" />,
  cylinder: <path d="M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3v12c0 1.7-3.1 3-7 3s-7-1.3-7-3zM5 6c0 1.7 3.1 3 7 3s7-1.3 7-3" />,
  prism: <path d="M12 3l7 4v10l-7 4-7-4V7zM12 3v14M5 7l7 10 7-10" />,
  pushpull: <path d="M5 14h14v6H5zM12 12V2M9 5l3-3 3 3" />,
  layers: <path d="M12 4l8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4" />,
  eye: <path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />,
  eyeOff: <path d="M4 4l16 16M2 12s4-6 10-6c1.5 0 2.9.4 4.1 1M22 12s-4 6-10 6c-1.5 0-2.9-.4-4.1-1" />,
  lock: <path d="M6 11h12v9H6zM6 11V7a6 6 0 0 1 12 0v4" />,
  unlock: <path d="M6 11h12v9H6zM6 11V7a6 6 0 0 1 11.5-2" />,
  plus: <path d="M12 5v14M5 12h14" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  sun: <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" />,
  moon: <path d="M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z" />,
  grid: <path d="M4 4h16v16H4zM4 10h16M4 16h16M10 4v16M16 4v16" />,
  snap: <path d="M6 4v7a6 6 0 0 0 12 0V4h-4v7a2 2 0 0 1-4 0V4z" />,
  ortho: <path d="M5 5v14h14M5 5h6v6" />,
  fit: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  file: <path d="M6 2h9l4 4v16H6zM14 2v5h5" />,
  open: <path d="M3 6h6l2 2h10v11H3zM3 6v13" />,
  save: <path d="M5 3h11l3 3v15H5zM8 3v5h7V3M8 21v-7h8v7" />,
  export: <path d="M12 3v12M8 7l4-4 4 4M4 15v6h16v-6" />,
  import: <path d="M12 15V3M8 11l4 4 4-4M4 15v6h16v-6" />,
  camera: <path d="M3 8h4l2-3h6l2 3h4v12H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" />,
  cameraOrtho: <path d="M3 8h4l2-3h6l2 3h4v12H3zM8 16l8-6" />,
  wire: <path d="M4 19L12 5l8 14zM4 19h16M12 5v14M4 19l8-7 8 7" />,
  shaded: <path d="M12 3a9 9 0 0 1 0 18z" />,
  realistic: <path d="M12 3a9 9 0 0 0 0 18zM12 3v18M12 3a9 9 0 0 1 0 18" />,
  plan: <path d="M4 4h16v16H4zM4 10h7v10M11 10h9" />,
  front: <path d="M4 4h16v16H4zM8 8h8v8H8" />,
  section: <path d="M4 4h16v16H4zM3 12h5M16 12h5" />,
  iso: <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12L4 7.5M12 12v9" />,
  settings: <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" />,
  info: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 10v8M12 7v1" />,
  panel: <path d="M4 4h16v16H4zM14 4v16" />,
  logo: <path d="M4 20L16 8M14 6l4 4M9 15l-2 6 6-2M13 3h8v8" />,
};

export function Icon({ name, size = 18 }: { name: IconName; size?: number }): React.ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {P[name]}
    </svg>
  );
}
