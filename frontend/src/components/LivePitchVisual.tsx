import type { BallEvent } from '../types';

interface LivePitchVisualProps {
  latestBall: BallEvent | null;
}

export function LivePitchVisual({ latestBall }: LivePitchVisualProps) {
  const isWicket = Boolean(latestBall?.is_wicket);
  const runs = latestBall?.batter_runs ?? 4;
  const isSix = runs === 6;
  const isFour = runs === 4;

  // Vertical 2:3 field (200 x 300) matching the reference pitch map
  const angleDeg = latestBall?.trajectory?.angle_deg ?? ((latestBall?.seq ?? 1) * 53) % 360;
  const rad = (angleDeg * Math.PI) / 180;
  const reach = isSix ? 84 : isFour ? 74 : runs > 0 ? 44 : 14;

  const batterX = 100;
  const batterY = 140;
  const endX = batterX + Math.cos(rad) * reach;
  const endY = batterY + Math.sin(rad) * (reach * 1.15);
  const ctrlX = (batterX + endX) / 2 - 14;
  const ctrlY = Math.min(batterY, endY) - (isSix ? 42 : isFour ? 26 : 12);

  const strokeColor = isWicket ? '#D91418' : '#D2FF24';

  return (
    <div className="pp-pitch-map-card" aria-hidden="true">
      <svg viewBox="0 0 200 300" className="pitch-svg">
        <defs>
          <filter id="ballGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Outer boundary oval */}
        <ellipse
          cx="100"
          cy="150"
          rx="86"
          ry="128"
          fill="none"
          stroke="rgba(246,247,244,0.72)"
          strokeWidth="1.2"
        />
        {/* Inner 30-yard dashed oval */}
        <ellipse
          cx="100"
          cy="150"
          rx="52"
          ry="78"
          fill="none"
          stroke="rgba(246,247,244,0.5)"
          strokeDasharray="4 4"
          strokeWidth="1"
        />

        {/* Center tan pitch strip */}
        <rect
          x="91"
          y="114"
          width="18"
          height="72"
          rx="2"
          fill="rgba(214, 189, 134, 0.85)"
          stroke="rgba(246,247,244,0.45)"
          strokeWidth="1"
        />
        {/* Crease lines */}
        <line x1="87" y1="122" x2="113" y2="122" stroke="#F6F7F4" strokeWidth="1" />
        <line x1="87" y1="178" x2="113" y2="178" stroke="#F6F7F4" strokeWidth="1" />

        {/* Stumps */}
        <g className={isWicket ? 'stumps-hit' : ''}>
          <line x1="97" y1="115" x2="97" y2="121" stroke={isWicket ? '#D91418' : '#3a2e1d'} strokeWidth="1.5" />
          <line x1="100" y1="115" x2="100" y2="121" stroke={isWicket ? '#D91418' : '#3a2e1d'} strokeWidth="1.5" />
          <line x1="103" y1="115" x2="103" y2="121" stroke={isWicket ? '#D91418' : '#3a2e1d'} strokeWidth="1.5" />
        </g>

        {latestBall ? (
          <g key={latestBall.seq}>
            {!isWicket ? (
              <path
                d={`M ${batterX} ${batterY} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`}
                fill="none"
                stroke={strokeColor}
                strokeWidth="3"
                strokeLinecap="round"
                filter="url(#ballGlow)"
                className="shot-arc-path"
              />
            ) : null}

            <circle
              cx={isWicket ? 100 : endX}
              cy={isWicket ? 118 : endY}
              r="7"
              fill="none"
              stroke={strokeColor}
              strokeWidth="1.8"
              className="impact-ring"
            />
            <circle
              cx={isWicket ? 100 : endX}
              cy={isWicket ? 118 : endY}
              r="4.5"
              fill="#F6F7F4"
              filter="url(#ballGlow)"
              className="impact-ball"
            />
          </g>
        ) : null}
      </svg>
    </div>
  );
}
