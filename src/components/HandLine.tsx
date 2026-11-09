/** A slightly wobbly pen line, like the one at the bottom of the sketch. */
export function HandLine() {
  return (
    <svg className="hand-line" viewBox="0 0 400 12" preserveAspectRatio="none" aria-hidden>
      <path d="M2 6 C 60 3, 110 8, 170 5 S 290 4, 330 7 S 385 9, 398 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
