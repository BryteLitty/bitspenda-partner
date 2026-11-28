interface LiquidBackdropProps {
  /**
   * `drift`: the blobs move slowly (auth pages, which have a single glass card over it).
   * `still`: same blob shapes, no animation. Use it wherever several backdrop-filter surfaces
   * sit on top (the signed-in app shell): a moving backdrop makes each of them re-blur every frame.
   */
  variant?: 'drift' | 'still';
}

/** Fixed colour field that the glass surfaces blur. Decorative only. */
export function LiquidBackdrop({ variant = 'still' }: LiquidBackdropProps) {
  return (
    <div className={variant === 'still' ? 'liquid-backdrop liquid-backdrop-still' : 'liquid-backdrop'} aria-hidden="true">
      <div className="blob blob-1" />
      <div className="blob blob-2" />
      <div className="blob blob-3" />
      <div className="blob blob-4" />
      <div className="grain" />
    </div>
  );
}
