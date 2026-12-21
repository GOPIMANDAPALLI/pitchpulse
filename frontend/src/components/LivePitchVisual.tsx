import type { BallEvent } from '../types';

interface LivePitchVisualProps {
  latestBall: BallEvent | null;
}

export function LivePitchVisual({ latestBall }: LivePitchVisualProps) {
  const isWicket = Boolean(latestBall?.is_wicket);
  const runs = latestBall?.batter_runs ?? 0;
  const isSix = runs === 6;
  const isFour = runs === 4;

  // Compute deterministic shot endpoint in the 320x220 field viewBox
  const angleDeg = latestBall?.trajectory?.angle_deg ?? ((latestBall?.seq ?? 1) * 53) % 360;
  const rad = (angleDeg * Math.PI) / 180;
  const reach = isSix ? 98 : isFour ? 86 : runs > 0 ? 48 : 14;

  const batterX = 160;
  const batterY = 128;
  const endX = batterX + Math.cos(rad) * reach;
  const endY = batterY + Math.sin(rad) * (reach * 0.68);
  const ctrlX = (batterX + endX) / 2;
  const ctrlY = Math.min(batterY, endY) - (isSix ? 58 : isFour ? 26 : 12);

  const strokeColor = isWicket
    ? '#D91418'
    : isSix || isFour
      ? '#D2FF24'
      : '#F6F7F4';

  return (
    <div className="live-pitch-visual" aria-hidden="true">
      <svg viewBox="0 0 320 220" className="pitch-svg">
        <defs>
          <radialGradient id="fieldGlow" cx="50%" cy="55%" r="50%">
            <stop offset="0%" stopColor={isWicket ? '#D91418' : '#D2FF24'} stopOpacity="0.16" />
            <stop offset="100%" stopColor="#080A0B" stopOpacity="0" />
          </radialGradient>
          <filter id="ballGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Subtle stadium turf radar */}
        <ellipse cx="160" cy="122" rx="138" ry="86" fill="url(#fieldGlow)" stroke="rgba(246,247,244,0.16)" strokeWidth="1.2" />
        <ellipse cx="160" cy="122" rx="74" ry="46" fill="none" stroke="rgba(246,247,244,0.1)" strokeDasharray="4 4" strokeWidth="1" />

        {/* Pitch strip */}
        <rect x="148" y="88" width="24" height="68" rx="3" fill="rgba(210, 255, 36, 0.08)" stroke="rgba(246,247,244,0.22)" strokeWidth="1" />
        {/* Crease lines */}
        <line x1="142" y1="96" x2="178" y2="96" stroke="rgba(246,247,244,0.35)" strokeWidth="1" />
        <line x1="142" y1="148" x2="178" y2="148" stroke="rgba(246,247,244,0.45)" strokeWidth="1.2" />

        {/* Stumps at batter's end */}
        <g className={isWicket ? 'stumps-hit' : ''}>
          <line x1="156" y1="148" x2="156" y2="157" stroke={isWicket ? '#D91418' : '#F6F7F4'} strokeWidth="1.6" />
          <line x1="160" y1="148" x2="160" y2="157" stroke={isWicket ? '#D91418' : '#F6F7F4'} strokeWidth="1.6" />
          <line x1="164" y1="148" x2="164" y2="157" stroke={isWicket ? '#D91418' : '#F6F7F4'} strokeWidth="1.6" />
        </g>

        {latestBall ? (
          <g key={latestBall.seq}>
            {/* Bowler delivery path down the pitch */}
            <line
              x1="160"
              y1="94"
              x2="160"
              y2="145"
              stroke="rgba(246, 247, 244, 0.45)"
              strokeWidth="1.5"
              strokeDasharray="3 3"
              className="pitch-delivery-line"
            />

            {/* Shot trajectory arc (if not a wicket/dot) */}
            {!isWicket && runs > 0 ? (
              <path
                d={`M ${batterX} ${batterY} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`}
                fill="none"
                stroke={strokeColor}
                strokeWidth={isSix || isFour ? '2.6' : '1.8'}
                strokeLinecap="round"
                filter="url(#ballGlow)"
                className="shot-arc-path"
              />
            ) : null}

            {/* Impact / Boundary / Wicket shockwave */}
            <circle
              cx={isWicket ? 160 : endX}
              cy={isWicket ? 150 : endY}
              r={isSix ? 12 : 8}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2"
              className="impact-ring"
            />

            {/* Animated cricket ball */}
            <circle
              cx={isWicket ? 160 : endX}
              cy={isWicket ? 150 : endY}
              r="4.5"
              fill={strokeColor}
              filter="url(#ballGlow)"
              className="impact-ball"
            />
          </g>
        ) : null}
      </svg>
    </div>
  );
}
