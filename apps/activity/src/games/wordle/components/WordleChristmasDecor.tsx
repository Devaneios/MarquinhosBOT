import './WordleChristmasDecor.css';

const asset = (name: string) => `/termo/christmas/${name}.png?rev=2`;

/** The scenery is decorative and never captures game input. */
export function WordleChristmasDecor() {
  return (
    <div className="wordle-christmas-stage" aria-hidden="true">
      <img className="wordle-christmas-desk" src={asset('desk')} alt="" />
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
    <img className="wordle-christmas-pocket" src={asset('pocket')} alt="" />
  );
}
