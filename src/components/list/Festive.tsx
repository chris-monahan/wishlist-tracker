// The Christmas decorations. All of them are drawn here, they sit at the
// edges of a list and never among its gifts, and none of them means anything:
// each is hidden from screen readers.

/** One holly leaf, lying along the line from its stalk to its tip. */
const LEAF = "M0,0 Q1.5,-4 5,-5.5 Q8,-3 12,-7 Q15.5,-3.2 19,-5.5 Q21.5,-2.5 26,0 Q21.5,2.5 19,5.5 Q15.5,3.2 12,7 Q8,3 5,5.5 Q1.5,4 0,0 Z";

/** A star with four points, as large as the box it is given. */
const STAR = "M0,-7 Q0.9,-0.9 7,0 Q0.9,0.9 0,7 Q-0.9,0.9 -7,0 Q-0.9,-0.9 0,-7 Z";

/** A sprig of holly: two leaves and three berries. */
export function Holly() {
  const leaf = (
    <>
      <path d={LEAF} fill="var(--pine)" />
      <path d="M2.5,0 L22.5,0" fill="none" stroke="var(--paper)" strokeWidth="0.7" strokeLinecap="round" opacity="0.7" />
    </>
  );
  return (
    <svg viewBox="-31 -10.5 62 17" width="80" height="22" focusable="false">
      <g transform="translate(4,1) rotate(-14)">{leaf}</g>
      <g transform="translate(-4,1) scale(-1,1) rotate(-14)">{leaf}</g>
      {[
        [-2.7, 1.6],
        [2.7, 1.6],
        [0, -2.7],
      ].map(([x, y]) => (
        <g key={`${x}`}>
          <circle cx={x} cy={y} r="2.8" fill="var(--berry)" />
          <circle cx={x - 0.9} cy={y - 0.9} r="0.7" fill="#fff" opacity="0.45" />
        </g>
      ))}
    </svg>
  );
}

/** The line under a list's title, with a sprig of holly at its middle. */
export function HollyRule() {
  return (
    <div className="head-rule is-decked" aria-hidden>
      <span />
      <Holly />
      <span />
    </div>
  );
}

/** A small star that closes a list, the way a printed card is finished off. */
export function Flourish() {
  return (
    <div className="flourish" aria-hidden>
      <span />
      <svg viewBox="-8 -8 16 16" width="15" height="15" focusable="false">
        <path d={STAR} fill="var(--berry)" />
      </svg>
      <span />
    </div>
  );
}

/** Where each star of the burst sits around the name it celebrates, how large it is, and when it starts. */
const BURST: { x: number; y: number; size: number; after: number; colour: string }[] = [
  { x: -30, y: -9, size: 1, after: 0, colour: "var(--berry)" },
  { x: -13, y: -17, size: 0.65, after: 120, colour: "var(--pine)" },
  { x: 8, y: -19, size: 0.85, after: 60, colour: "var(--berry)" },
  { x: 27, y: -11, size: 0.6, after: 200, colour: "var(--pine)" },
  { x: 31, y: 8, size: 0.75, after: 140, colour: "var(--berry)" },
  { x: -28, y: 11, size: 0.55, after: 240, colour: "var(--pine)" },
];

/** A few stars that come and go around your name, once, when you say you are getting something. */
export function Cheer({ onDone }: { onDone(): void }) {
  return (
    <svg className="cheer" viewBox="-40 -26 80 52" width="80" height="52" aria-hidden focusable="false">
      {BURST.map((star, i) => (
        <g key={i} transform={`translate(${star.x},${star.y}) scale(${star.size})`}>
          <path d={STAR} fill={star.colour} style={{ animationDelay: `${star.after}ms` }} onAnimationEnd={i === BURST.length - 1 ? onDone : undefined} />
        </g>
      ))}
    </svg>
  );
}
