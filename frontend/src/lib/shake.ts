/** Replays the M7 error shake on an element (.t-input or .t-shake) from a clean baseline. */
export function shake(el: HTMLElement): void {
  el.classList.remove('is-shaking');
  void el.offsetWidth; // reflow so the animation restarts
  el.classList.add('is-shaking');
}
