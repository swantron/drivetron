import qrcode from "qrcode-generator";

/** A QR code as one SVG path, black on whatever's behind it (print it on white, with a margin around it). */
export function QrCode({ url, className }: { url: string; className?: string }) {
  // Error correction M: a sheet in a glovebox gets creased. Type 0 picks the smallest code that fits
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount();
  let d = "";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!qr.isDark(y, x)) continue;
      let end = x + 1;
      while (end < n && qr.isDark(y, end)) end++;
      d += `M${x} ${y}h${end - x}v1H${x}z`;
      x = end;
    }
  }
  return (
    <svg viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges" className={className} role="img" aria-label={`QR code for ${new URL(url).host}`}>
      <path d={d} fill="#000" />
    </svg>
  );
}
