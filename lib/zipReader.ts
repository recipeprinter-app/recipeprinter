// ─────────────────────────────────────────────────────────────────────────────
// Reading a ZIP archive from a file on disk, one entry at a time.
//
// `unzipSync` wants the whole archive in memory. A Paprika library with its
// photos can be most of a gigabyte, which a tablet's tab doesn't survive. A
// ZIP keeps an index at its end saying where every entry is, so this reads the
// index, then only the piece of the file each entry sits in.
//
// Format: APPNOTE.TXT (pkware.com). Offsets below are its field offsets.
// ─────────────────────────────────────────────────────────────────────────────

export interface ZipEntry {
  name: string;
  /** The index's own claim, known before anything is unpacked. */
  size: number;
  /** Reads and unpacks this entry from the file. Throws if it can't. */
  read: () => Promise<Uint8Array<ArrayBuffer>>;
}

const END_SIGNATURE = 0x06054b50;
const END64_LOCATOR_SIGNATURE = 0x07064b50;
const END64_SIGNATURE = 0x06064b50;
const INDEX_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
/** The end record, and the longest comment that can follow it. */
const END_BYTES = 22;
const MAX_COMMENT = 0xffff;
/** An index larger than this isn't a recipe library's. */
const MAX_INDEX_BYTES = 64 * 1024 * 1024;

async function bytesOf(file: Blob, from: number, to: number): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await file.slice(from, to).arrayBuffer());
}

function viewOf(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function uint64(view: DataView, at: number): number {
  return view.getUint32(at + 4, true) * 0x1_0000_0000 + view.getUint32(at, true);
}

/** Every entry in the archive, in its index's order. Throws on a damaged one. */
export async function readZipIndex(file: Blob): Promise<ZipEntry[]> {
  const tailStart = Math.max(0, file.size - END_BYTES - MAX_COMMENT);
  const tail = await bytesOf(file, tailStart, file.size);
  const tailView = viewOf(tail);
  let end = tail.length - END_BYTES;
  while (end >= 0 && tailView.getUint32(end, true) !== END_SIGNATURE) end -= 1;
  if (end < 0) throw new Error("zip: no index");

  let count = tailView.getUint16(end + 10, true);
  let indexSize = tailView.getUint32(end + 12, true);
  let indexStart = tailView.getUint32(end + 16, true);
  // ZIP64, for archives past 4 GB or 65,535 entries, and writers that always use it.
  if (end >= 20 && tailView.getUint32(end - 20, true) === END64_LOCATOR_SIGNATURE) {
    const at = uint64(tailView, end - 20 + 8);
    const record = await bytesOf(file, at, at + 56);
    const view = viewOf(record);
    if (record.length < 56 || view.getUint32(0, true) !== END64_SIGNATURE) throw new Error("zip: bad zip64 index");
    count = uint64(view, 32);
    indexSize = uint64(view, 40);
    indexStart = uint64(view, 48);
  }
  if (indexSize > MAX_INDEX_BYTES || indexStart + indexSize > file.size) throw new Error("zip: bad index");

  const index = await bytesOf(file, indexStart, indexStart + indexSize);
  const view = viewOf(index);
  const entries: ZipEntry[] = [];
  let at = 0;
  for (let i = 0; i < count; i += 1) {
    if (at + 46 > index.length || view.getUint32(at, true) !== INDEX_SIGNATURE) throw new Error("zip: bad index");
    const utf8 = (view.getUint16(at + 8, true) & 0x800) !== 0;
    const method = view.getUint16(at + 10, true);
    let packed = view.getUint32(at + 20, true);
    let size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    let offset = view.getUint32(at + 42, true);
    const nameEnd = at + 46 + nameLength;
    const extraEnd = nameEnd + extraLength;
    if (extraEnd > index.length) throw new Error("zip: bad index");
    const name = new TextDecoder(utf8 ? "utf-8" : "latin1").decode(index.subarray(at + 46, nameEnd));

    // ZIP64 sizes, each present only where the 32-bit field is full.
    for (let extra = nameEnd; extra + 4 <= extraEnd; ) {
      const length = view.getUint16(extra + 2, true);
      if (view.getUint16(extra, true) === 1) {
        let field = extra + 4;
        const next = () => {
          if (field + 8 > extraEnd) throw new Error("zip: bad index");
          field += 8;
          return uint64(view, field - 8);
        };
        if (size === 0xffffffff) size = next();
        if (packed === 0xffffffff) packed = next();
        if (offset === 0xffffffff) offset = next();
      }
      extra += 4 + length;
    }

    entries.push({ name, size, read: () => readEntry(file, { method, packed, size, offset, nameLength }) });
    at = extraEnd + commentLength;
  }
  return entries;
}

async function readEntry(
  file: Blob,
  entry: { method: number; packed: number; size: number; offset: number; nameLength: number },
): Promise<Uint8Array<ArrayBuffer>> {
  // The entry's own header can carry a longer extra field than the index's, so
  // read a little past it: one read for nearly every entry, two at worst.
  const guess = entry.offset + 30 + entry.nameLength + 1024 + entry.packed;
  let bytes = await bytesOf(file, entry.offset, Math.min(file.size, guess));
  const view = viewOf(bytes);
  if (bytes.length < 30 || view.getUint32(0, true) !== LOCAL_SIGNATURE) throw new Error("zip: bad entry");
  const start = 30 + view.getUint16(26, true) + view.getUint16(28, true);
  const end = start + entry.packed;
  if (end > bytes.length) bytes = await bytesOf(file, entry.offset, entry.offset + end);
  if (end > bytes.length) throw new Error("zip: entry cut short");
  const data = bytes.subarray(start, end);
  if (entry.method === 0) return data;
  if (entry.method !== 8) throw new Error(`zip: method ${entry.method}`);
  const { inflateSync } = await import("fflate");
  // Unpacked into the size the index gave and no more, so an entry can't grow
  // past the limit it was checked against.
  return inflateSync(data, { out: new Uint8Array(entry.size) });
}
