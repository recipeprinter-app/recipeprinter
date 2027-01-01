/** The quiet border a scanner needs, in the code's own squares. */
const MARGIN = 4;
/** Large enough to print sharp on a table card: about 1,000 px across. */
const SQUARE_PX = 24;

/** A link's QR code: which squares are dark, without its border. */
export async function qrSquares(text: string): Promise<boolean[][]> {
  const { default: qrcode } = await import("qrcode-generator");
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (__, column) => qr.isDark(row, column)));
}

/** The code as a picture to save, print or drop into an invitation: black on
    white with its border, so it scans on any background. */
export async function qrPng(text: string): Promise<string> {
  const squares = await qrSquares(text);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = (squares.length + MARGIN * 2) * SQUARE_PX;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#000";
  squares.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) context.fillRect((x + MARGIN) * SQUARE_PX, (y + MARGIN) * SQUARE_PX, SQUARE_PX, SQUARE_PX);
    }),
  );
  return canvas.toDataURL("image/png");
}
