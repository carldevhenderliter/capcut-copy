import React from 'react';
const Glyph=({size=16,children})=><svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{children}</svg>;
export const SplitIcon=props=><Glyph {...props}><path d="M5 5h4v14H5M19 5h-4v14h4M12 3v18"/></Glyph>;
export const TrimStartIcon=props=><Glyph {...props}><path d="M5 5h4v14H5M13 5h6M13 19h6M15 5v14M3 12h4"/></Glyph>;
export const TrimEndIcon=props=><Glyph {...props}><path d="M19 5h-4v14h4M5 5h6M5 19h6M9 5v14M17 12h4"/></Glyph>;
