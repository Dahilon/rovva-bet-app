// Real, scannable QR codes for squad invites. Loaded on demand (only the squad page needs it).
import qrcode from 'qrcode-generator';

// Returns the inner SVG markup (modules as rounded squares) for `text`, in a `size` x `size` module grid plus a quiet zone.
// Light rounded dots; the page paints them on a dark tile (set by CSS `fill`). A small gap in the middle is left for the logo dot.
export function qrSvgInner(text) {
  const qr = qrcode(0, 'H'); // highest error correction so the centre dot never breaks scanning
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  const quiet = 2;
  const total = count + quiet * 2;
  const centre = count / 2;
  const hole = Math.max(2.2, count * 0.085);
  const cells = [];
  for (let row = 0; row < count; row += 1) {
    for (let column = 0; column < count; column += 1) {
      if (!qr.isDark(row, column)) continue;
      if (Math.hypot(row + 0.5 - centre, column + 0.5 - centre) < hole) continue;
      cells.push(`<rect x="${column + quiet + 0.08}" y="${row + quiet + 0.08}" width=".84" height=".84" rx=".26"/>`);
    }
  }
  return { total, centre: centre + quiet, hole, markup: cells.join('') };
}
