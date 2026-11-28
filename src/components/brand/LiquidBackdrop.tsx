/** Fixed, slowly drifting colour field that the glass surfaces blur. Decorative only. */
export function LiquidBackdrop() {
  return (
    <div className="liquid-backdrop" aria-hidden="true">
      <div className="blob blob-1" />
      <div className="blob blob-2" />
      <div className="blob blob-3" />
      <div className="blob blob-4" />
      <div className="grain" />
    </div>
  );
}
