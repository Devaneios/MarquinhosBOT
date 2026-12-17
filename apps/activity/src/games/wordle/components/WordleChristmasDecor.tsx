import { useId, type CSSProperties } from 'react';
import './WordleChristmasDecor.css';

const asset = (name: string) => `/termo/christmas/${name}.png?rev=3`;

// Coordinates follow the source artwork so the snow scales with the window.
const deskWindow = {
  viewBox: '0 0 848 1440',
  flakeSizes: [7, 11, 17],
  flakeCounts: [5, 4, 2],
  clip: 'M224 112 H448 V304 H144 V272 H176 V208 H208 V160 H224 Z M144 384 H448 V448 H416 V416 H384 V448 H336 V480 H304 V512 H240 V464 H144 Z',
  panes: [
    { x: 144, y: 112, width: 304, height: 192 },
    { x: 144, y: 384, width: 304, height: 144 },
  ],
};

const pocketWindow = {
  viewBox: '0 0 1200 270',
  flakeSizes: [3, 5, 8],
  flakeCounts: [3, 2, 1],
  clip: 'M432 25 H610 V92 H432 Z M620 25 H800 V92 H620 Z M432 102 H610 V170 H432 Z M620 102 H800 V170 H620 Z',
  panes: [
    { x: 432, y: 25, width: 178, height: 67 },
    { x: 620, y: 25, width: 180, height: 67 },
    { x: 432, y: 102, width: 178, height: 68 },
    { x: 620, y: 102, width: 180, height: 68 },
  ],
};

function WindowSnow({ window }: { window: typeof deskWindow }) {
  const clipId = `snow-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg
      className="wordle-window-snow"
      viewBox={window.viewBox}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <path d={window.clip} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        {window.panes.flatMap((pane, paneIndex) =>
          window.flakeSizes.map((size, depth) => (
            <g key={`${paneIndex}-${depth}`} data-snow-depth={depth}>
              {Array.from({ length: window.flakeCounts[depth] }, (_, index) => {
                const seed = index + depth * 7 + paneIndex * 23;
                const phase = (seed * 0.61803398875 + 0.17) % 1;
                const direction = seed % 2 === 0 ? 1 : -1;
                const drift = Math.round(pane.width * 0.07);
                const duration = [7, 4.8, 3.2][depth] * (0.9 + phase * 0.2);
                const style = {
                  '--snow-travel': `${pane.height + size}px`,
                  '--snow-half-travel': `${(pane.height + size) / 2}px`,
                  '--snow-drift': `${direction * drift}px`,
                  '--snow-sway': `${direction * -drift * 0.3}px`,
                  '--snow-still-y': `${phase * (pane.height + size)}px`,
                  animationDuration: `${duration}s`,
                  animationDelay: `${-phase * duration}s`,
                } as CSSProperties;
                return (
                  <rect
                    key={seed}
                    className="wordle-window-flake"
                    x={
                      pane.x +
                      drift +
                      ((phase * 13.7) % 1) * (pane.width - 2 * drift - size)
                    }
                    y={pane.y - size}
                    width={size}
                    height={size}
                    opacity={[0.48, 0.72, 0.95][depth]}
                    style={style}
                  />
                );
              })}
            </g>
          )),
        )}
      </g>
    </svg>
  );
}

function MugSteam({
  compact = false,
  clipId,
}: {
  compact?: boolean;
  clipId?: string;
}) {
  return (
    <svg
      className="wordle-mug-steam"
      viewBox={compact ? '0 0 1200 270' : '0 0 848 1440'}
      aria-hidden="true"
    >
      {clipId && (
        <defs>
          {/* Hide the steam painted into the desk so the animated wisps replace it. */}
          <clipPath id={clipId} clipPathUnits="objectBoundingBox">
            <path
              clipRule="evenodd"
              d="M0 0 H1 V1 H0 Z M0.29717 0.64236 H0.3467 V0.71111 H0.29717 Z"
            />
          </clipPath>
        </defs>
      )}
      <g
        transform={
          compact ? 'translate(332 184) scale(.52)' : 'translate(280 1024)'
        }
      >
        {[0, 1, 2].map((index) => (
          <g key={index} transform={index === 1 ? 'scale(-1 1)' : undefined}>
            <path
              className="wordle-mug-steam-wisp"
              d="M-8 0 H0 V-8 H8 V-24 H0 V-16 H-8 Z"
              style={{ animationDelay: `${-index * 1.2}s` }}
            />
          </g>
        ))}
      </g>
    </svg>
  );
}

/** The scenery is decorative and never captures game input. */
export function WordleChristmasDecor() {
  const steamClipId = `steam-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <div className="wordle-christmas-stage" aria-hidden="true">
      <div className="wordle-christmas-desk">
        <img
          src={asset('desk')}
          alt=""
          style={{ clipPath: `url(#${steamClipId})` }}
        />
        <WindowSnow window={deskWindow} />
        <MugSteam clipId={steamClipId} />
      </div>
      <img className="wordle-christmas-tree" src={asset('tree')} alt="" />
    </div>
  );
}

/** Pixel branches and a continuous string of lights frame the playing area. */
export function WordleChristmasTrim() {
  return (
    <div className="wordle-christmas-trim" aria-hidden="true">
      <div className="wordle-christmas-lights">
        <svg
          viewBox="0 0 100 14"
          preserveAspectRatio="none"
          shapeRendering="crispEdges"
        >
          <path d="M0 0 Q50 24 100 0 V2 Q50 26 0 2 Z" fill="#725482" />
        </svg>
        {/* Sample the wire at the center of each of its twelve equal sections. */}
        {[2, 5, 8, 10, 11, 12, 12, 11, 10, 8, 5, 2].map((drop, index) => (
          <span
            key={index}
            style={{
              marginTop: drop - 3,
              backgroundPositionX: `${-16 * (index % 4)}px`,
              // Odd phase stride alternates neighbors and scatters the highlights.
              animationDelay: `${-1600 * ((index * 5) % 12)}ms`,
            }}
          />
        ))}
      </div>
      {(['left', 'right'] as const).map((side) => (
        <img
          key={side}
          className={`wordle-christmas-corner wordle-christmas-corner-${side}`}
          src={asset(`bough-${side}`)}
          alt=""
        />
      ))}
    </div>
  );
}

export function WordleChristmasPocket() {
  return (
    <div className="wordle-christmas-pocket" aria-hidden="true">
      <img src={asset('pocket')} alt="" />
      <WindowSnow window={pocketWindow} />
      <MugSteam compact />
    </div>
  );
}
