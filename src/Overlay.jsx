import React from 'react';

// Fit an entire handle on a single line, even when all 20 characters are wide.
const pen = document.createElement('canvas').getContext('2d');
function Line({children, max = 64, width = 466, ...props}) {
  pen.font = 'bold 100px Arial';
  const size = Math.min(max, width * 98 / Math.max(1, pen.measureText(children).width));
  return <text fontWeight="bold" fontSize={size} {...props}>{children}</text>;
}

export default function Overlay({current, waiting, paused, loading, offline}) {
  const ready = !loading && !offline;
  const next = ready ? waiting.slice(0,3) : [];
  const tag = !ready ? 'LUCID QUEUE' : current ? 'NOW REVIEWING' : 'GAME REVIEWS';
  const title = !ready ? (offline ? 'Reconnecting…' : 'Connecting…') :
    current?.roblox_username || (waiting.length ? 'Starting soon' : paused ? 'On break' : 'Your turn?');
  return <main className="stream">
    <svg viewBox="0 0 540 960" role="img" aria-label="Roblox review queue" fontFamily="Arial, sans-serif" fill="white">
      <defs>
        <linearGradient id="top" x2="1" y2="1">
          <stop stopColor="#4120a4"/><stop offset="1" stopColor="#17102e"/>
        </linearGradient>
        <pattern id="dots" width="23" height="23" patternUnits="userSpaceOnUse">
          <circle cx="5" cy="5" r="2.3" fill="#ffffff" opacity=".16"/>
        </pattern>
      </defs>
      <rect width="540" height="960" fill="#0b0d1c"/>
      <rect width="540" height="315" fill="url(#top)"/>
      <path d="M255 0H540V197Z" fill="url(#dots)"/>
      <rect width="540" height="10" fill="#70ffe3"/>
      <g textAnchor="middle">
        <text x="270" y="117" fontSize="37" fontWeight="bold" letterSpacing="2" fill="#81ffe5">{tag}</text>
        <Line x="270" y="223" max={76} width={496}>{title}</Line>
      </g>
      <text x="27" y="388" fill="#b6a6ff" fontSize="39" fontWeight="bold">UP NEXT</text>
      <text x="513" y="388" textAnchor="end" fontSize="33" fill="#d9daf1">{ready ? waiting.length + ' waiting' : '—'}</text>
      {next.map((entry,i) => <g key={entry.id} transform={`translate(0,${421+i*100})`}>
        <rect x="18" width="504" height="88" rx="16" fill={i===0 ? '#272246' : '#17192e'}/>
        <text x="54" y="58" textAnchor="middle" fontSize="38" fontWeight="bold" fill="#9c91ff">{i+1}</text>
        <Line x="90" y="45" dominantBaseline="central" max={50} width={415}>{entry.roblox_username}</Line>
      </g>)}
      {!next.length && ready && <g textAnchor="middle">
        <Line x="270" y="544" max={54}>{paused ? 'Line is clear' : 'Be first in line'}</Line>
        <Line x="270" y="619" max={38} fill="#b9c2e1">{paused ? 'Check back soon' : 'Enter your Roblox name'}</Line>
      </g>}
      <rect x="0" y="752" width="540" height="208" fill={ready && !paused ? '#72ffe0' : '#cbc0ff'}/>
      <g fill="#0d1022" textAnchor="middle">
        <Line x="270" y="825" max={46}>{!ready ? 'SYNCING' : paused ? 'QUEUE PAUSED' : '!join RobloxName'}</Line>
        <Line x="270" y="896" max={52} width={510}>lucidqueue.netlify.app</Line>
      </g>
    </svg>
  </main>;
}
