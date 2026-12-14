import React, { useId } from 'react';

export default function OrbVisual({ size = 'md', className = '', fit = 'contain', showSun = true }) {
  const uid = useId().replace(/:/g, '');
  const mapGradId = `jalur-map-${uid}`;
  const hillGradId = `jalur-hill-${uid}`;
  const puckGradId = `jalur-puck-${uid}`;

  const isBanner = size === 'banner';

  const sizeConfig = {
    sm: {
      box: 'w-14 h-10 rounded-xl p-1 border-2 shadow-edge-sm',
    },
    md: {
      box: 'w-48 h-32 sm:w-56 sm:h-36 rounded-[26px] p-1.5 border-2 shadow-edge',
    },
    lg: {
      box: 'w-60 h-40 sm:w-72 sm:h-44 rounded-[30px] p-2 border-2 shadow-pop',
    },
    xl: {
      box: 'w-72 h-48 rounded-[34px] p-2.5 border-2 shadow-pop',
    },
    banner: {
      box: 'w-full h-44 sm:h-56 md:h-64',
    }
  }[size] || {
    box: 'w-48 h-32 sm:w-56 sm:h-36 rounded-[26px] p-1.5 border-2 shadow-edge',
  };

  if (isBanner) {
    const roadD = 'M 60 102 C 110 102, 130 78, 180 78 C 240 78, 260 60, 320 60 C 380 60, 400 38, 460 38 C 510 38, 530 20, 580 18';

    return (
      <div className={`relative select-none ${className}`} title="Peta Perjalanan Jalur">
        <svg
          viewBox="0 0 640 150"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          preserveAspectRatio={fit === 'cover' ? 'xMaxYMax slice' : fit === 'corner' || fit === 'width' ? 'xMaxYMax meet' : 'xMidYMid meet'}
          className={fit === 'width' ? 'block w-full h-auto' : fit !== 'contain' ? 'w-full h-full' : `${sizeConfig.box} w-full h-full`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={hillGradId} x1="340" y1="25" x2="640" y2="150" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#B5EAD0" />
              <stop offset="100%" stopColor="#7FD8AE" />
            </linearGradient>
            <radialGradient id={puckGradId} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FFF1CC" />
              <stop offset="45%" stopColor="#FFD166" />
              <stop offset="100%" stopColor="#F08060" />
            </radialGradient>
          </defs>

          {/* Sun / Horizon Sticker */}
          {showSun && <circle cx="48" cy="34" r="16" fill="#FFE29A" stroke="#10241D" strokeOpacity="0.18" strokeWidth="1.4" />}

          {/* Layered paper-cutout terrain hills */}
          <path d="M0 118 Q 160 92, 320 112 T 640 92 L 640 150 L 0 150 Z" fill="#CEE9D9" />
          <path d="M260 150 Q 380 76, 470 64 Q 540 55, 640 70 L 640 150 Z" fill={`url(#${hillGradId})`} fillOpacity="0.75" />

          {/* Winding road drop shadow */}
          <path d={roadD} stroke="#10241D" strokeOpacity="0.18" strokeWidth="13" strokeLinecap="round" transform="translate(0, 3.5)" />

          {/* Winding road dark ink outline */}
          <path d={roadD} stroke="#10241D" strokeWidth="12" strokeLinecap="round" />

          {/* Winding road crisp cream surface */}
          <path d={roadD} stroke="#FFFDF7" strokeWidth="8" strokeLinecap="round" />

          {/* Stop-motion marching center dashes */}
          <path d={roadD} stroke="#22A06B" strokeWidth="2.4" strokeLinecap="round" strokeDasharray="5 5" className="sm-path-step" />

          {/* Milestone 1: Start Node */}
          <g className="sm-pin-1">
            <circle cx="60" cy="102" r="8.2" fill="#10241D" />
            <circle cx="60" cy="102" r="5.5" fill="#22A06B" />
            <circle cx="60" cy="102" r="2.2" fill="#FFFDF7" />
          </g>

          {/* Milestone 2: Mid Checkpoint */}
          <g className="sm-pin-2">
            <circle cx="260" cy="60" r="7" fill="#10241D" />
            <circle cx="260" cy="60" r="4.6" fill="#5DB8CB" />
            <circle cx="260" cy="60" r="1.8" fill="#FFFDF7" />
          </g>

          {/* Milestone 3: Upper Checkpoint */}
          <g className="sm-pin-3">
            <circle cx="460" cy="38" r="7" fill="#10241D" />
            <circle cx="460" cy="38" r="4.6" fill="#45BF86" />
            <circle cx="460" cy="38" r="1.8" fill="#FFFDF7" />
          </g>

          {/* Finish Peak Pedestal & Waving Marigold Flag */}
          <ellipse cx="580" cy="19.5" rx="9" ry="4.2" fill="#10241D" fillOpacity="0.2" />
          <circle cx="580" cy="18" r="7.5" fill="#10241D" />
          <circle cx="580" cy="18" r="5.2" fill="#FFD166" />
          <line x1="580" y1="18" x2="580" y2="2" stroke="#10241D" strokeWidth="2.6" strokeLinecap="round" />
          <g className="sm-flag">
            <path d="M 580 2 L 604 7.5 L 580 13" fill="#F7BC3C" stroke="#10241D" strokeWidth="1.7" strokeLinejoin="round" />
            <path d="M 583 4.3 L 596 7.5 L 583 10.5" fill="#FFF1CC" />
          </g>

          {/* Popping Paper-Cutout Sparkles around Finish */}
          <g className="sm-spark-a">
            <path d="M 600 12 L 601.3 8.7 L 602.6 12 L 605.9 13.3 L 602.6 14.6 L 601.3 17.9 L 600 14.6 L 596.7 13.3 Z" fill="#E9A21B" />
          </g>
          <g className="sm-spark-b">
            <path d="M 545 4 L 546.1 1.3 L 547.2 4 L 549.9 5.1 L 547.2 6.2 L 546.1 8.9 L 545 6.2 L 542.3 5.1 Z" fill="#22A06B" />
          </g>

          {/* Stop-Motion Hopping Traveler Puck */}
          <g className="sm-traveler-wide">
            <circle cx="0" cy="2" r="7" fill="#10241D" fillOpacity="0.28" />
            <circle cx="0" cy="0" r="7" fill={`url(#${puckGradId})`} stroke="#10241D" strokeWidth="2.2" />
            <circle cx="-1.8" cy="-2" r="1.9" fill="#FFFDF7" fillOpacity="0.95" />
          </g>
        </svg>
      </div>
    );
  }

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      title="Peta Perjalanan Jalur"
    >
      {/* Ambient studio halo */}
      <div
        className="absolute inset-0 rounded-[30px] blur-2xl opacity-60 bg-gradient-to-tr from-leaf-400/45 via-lake-300/30 to-marigold-300/40 pointer-events-none"
        style={{ transform: 'scale(1.14)' }}
      />

      {/* Tactile Stop-Motion Papercraft Diorama Frame */}
      <div
        className={`relative ${sizeConfig.box} sm-card-frame bg-paper-50 border-ink-900 overflow-hidden flex items-center justify-center`}
      >
        {/* Tiny Corner Craft Pins */}
        <span className="absolute top-1.5 left-1.5 w-1.5 h-1.5 rounded-full bg-ink-900/20 pointer-events-none z-10" />
        <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-ink-900/20 pointer-events-none z-10" />

        <svg
          viewBox="0 0 140 96"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full rounded-[18px] overflow-hidden"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={mapGradId} x1="0" y1="0" x2="140" y2="96" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFDF7" />
              <stop offset="55%" stopColor="#EFF9F2" />
              <stop offset="100%" stopColor="#DDF5E8" />
            </linearGradient>
            <linearGradient id={hillGradId} x1="70" y1="15" x2="140" y2="96" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#B5EAD0" />
              <stop offset="100%" stopColor="#7FD8AE" />
            </linearGradient>
            <radialGradient id={puckGradId} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FFF1CC" />
              <stop offset="45%" stopColor="#FFD166" />
              <stop offset="100%" stopColor="#F08060" />
            </radialGradient>
            <pattern id={`grid-${uid}`} width="12" height="12" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="0.85" fill="#10241D" fillOpacity="0.14" />
            </pattern>
          </defs>

          {/* Paper map base & subtle dot grid */}
          <rect x="0" y="0" width="140" height="96" rx="14" fill={`url(#${mapGradId})`} />
          <rect x="0" y="0" width="140" height="96" rx="14" fill={`url(#grid-${uid})`} />

          {/* Sun / Horizon Sticker */}
          <circle cx="24" cy="22" r="9" fill="#FFE29A" stroke="#10241D" strokeOpacity="0.18" strokeWidth="1.2" />

          {/* Layered paper-cutout terrain hills */}
          <path
            d="M0 78 Q 34 62, 68 74 T 140 62 L 140 96 L 0 96 Z"
            fill="#CEE9D9"
          />
          <path
            d="M52 96 Q 82 50, 114 44 Q 130 41, 140 48 L 140 96 Z"
            fill={`url(#${hillGradId})`}
            fillOpacity="0.75"
          />

          {/* Winding road drop shadow */}
          <path
            d="M 22 68 C 34 68, 40 56, 54 56 C 68 56, 74 42, 88 42 C 100 42, 105 26, 114 25"
            stroke="#10241D"
            strokeOpacity="0.18"
            strokeWidth="12"
            strokeLinecap="round"
            transform="translate(0, 2.5)"
          />

          {/* Winding road dark ink outline */}
          <path
            d="M 22 68 C 34 68, 40 56, 54 56 C 68 56, 74 42, 88 42 C 100 42, 105 26, 114 25"
            stroke="#10241D"
            strokeWidth="11"
            strokeLinecap="round"
          />

          {/* Winding road crisp cream surface */}
          <path
            d="M 22 68 C 34 68, 40 56, 54 56 C 68 56, 74 42, 88 42 C 100 42, 105 26, 114 25"
            stroke="#FFFDF7"
            strokeWidth="7.5"
            strokeLinecap="round"
          />

          {/* Stop-motion marching center dashes */}
          <path
            d="M 22 68 C 34 68, 40 56, 54 56 C 68 56, 74 42, 88 42 C 100 42, 105 26, 114 25"
            stroke="#22A06B"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeDasharray="4 4"
            className="sm-path-step"
          />

          {/* Milestone 1: Start Node */}
          <g className="sm-pin-1">
            <circle cx="22" cy="68" r="7.5" fill="#10241D" />
            <circle cx="22" cy="68" r="5" fill="#22A06B" />
            <circle cx="22" cy="68" r="2" fill="#FFFDF7" />
          </g>

          {/* Milestone 2: Mid Checkpoint */}
          <g className="sm-pin-2">
            <circle cx="54" cy="56" r="6.5" fill="#10241D" />
            <circle cx="54" cy="56" r="4.2" fill="#5DB8CB" />
            <circle cx="54" cy="56" r="1.6" fill="#FFFDF7" />
          </g>

          {/* Milestone 3: Upper Checkpoint */}
          <g className="sm-pin-3">
            <circle cx="88" cy="42" r="6.5" fill="#10241D" />
            <circle cx="88" cy="42" r="4.2" fill="#45BF86" />
            <circle cx="88" cy="42" r="1.6" fill="#FFFDF7" />
          </g>

          {/* Finish Peak Pedestal & Waving Marigold Flag */}
          <ellipse cx="114" cy="26.5" rx="8.5" ry="4" fill="#10241D" fillOpacity="0.2" />
          <circle cx="114" cy="25" r="7" fill="#10241D" />
          <circle cx="114" cy="25" r="4.8" fill="#FFD166" />
          <line x1="114" y1="25" x2="114" y2="7.5" stroke="#10241D" strokeWidth="2.4" strokeLinecap="round" />
          <g className="sm-flag">
            <path
              d="M 114 8 L 130 12.2 L 114 16.5 Z"
              fill="#F7BC3C"
              stroke="#10241D"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path d="M 116 10.2 L 125 12.2 L 116 14.2 Z" fill="#FFF1CC" />
          </g>

          {/* Popping Paper-Cutout Sparkles around Finish */}
          <g className="sm-spark-a">
            <path
              d="M 127 19 L 128.2 16 L 129.4 19 L 132.4 20.2 L 129.4 21.4 L 128.2 24.4 L 127 21.4 L 124 20.2 Z"
              fill="#E9A21B"
            />
          </g>
          <g className="sm-spark-b">
            <path
              d="M 102 10 L 103 7.5 L 104 10 L 106.5 11 L 104 12 L 103 14.5 L 102 12 L 99.5 11 Z"
              fill="#22A06B"
            />
          </g>

          {/* Stop-Motion Hopping Traveler Puck */}
          <g className="sm-traveler">
            <circle cx="0" cy="1.8" r="6" fill="#10241D" fillOpacity="0.28" />
            <circle cx="0" cy="0" r="6" fill={`url(#${puckGradId})`} stroke="#10241D" strokeWidth="2" />
            <circle cx="-1.6" cy="-1.8" r="1.6" fill="#FFFDF7" fillOpacity="0.95" />
          </g>
        </svg>
      </div>
    </div>
  );
}
