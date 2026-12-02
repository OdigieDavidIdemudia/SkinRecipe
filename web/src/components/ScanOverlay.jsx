export default function ScanOverlay() {
  return (
    <div className="scan-overlay" aria-hidden="true">
      <div className="scan-overlay-dots" />
      <div className="scan-overlay-line" />
      <span className="scan-corner scan-corner--tl" />
      <span className="scan-corner scan-corner--tr" />
      <span className="scan-corner scan-corner--bl" />
      <span className="scan-corner scan-corner--br" />
    </div>
  )
}
