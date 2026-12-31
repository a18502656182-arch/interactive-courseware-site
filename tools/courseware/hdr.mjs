// Radiance RGBE (.hdr)：解码后按 2×2 平均缩小，再编码。只处理「-Y 高 +X 宽」的新式 RLE 文件。
export function halveHdr(buf) {
  const { width: W, height: H, data } = decode(buf)
  const w = W >> 1, h = H >> 1, out = new Float64Array(w * h * 3)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    const i = (y * 2 * W + x * 2) * 3 + c
    out[(y * w + x) * 3 + c] = (data[i] + data[i + 3] + data[i + W * 3] + data[i + W * 3 + 3]) / 4
  }
  return encode(out, w, h)
}

export function decode(buf) {
  const head = buf.subarray(0, 2048).toString('latin1')
  const m = /\n\n-Y (\d+) \+X (\d+)\n/.exec(head)
  if (!m) throw new Error('不支持的 HDR 文件头')
  const height = +m[1], width = +m[2], data = new Float64Array(width * height * 3)
  let p = m.index + m[0].length
  const line = new Uint8Array(width * 4)
  for (let y = 0; y < height; y++) {
    if (buf[p] !== 2 || buf[p + 1] !== 2 || (buf[p + 2] << 8 | buf[p + 3]) !== width) throw new Error('不支持的 HDR 扫描线')
    p += 4
    for (let c = 0; c < 4; c++) for (let x = 0; x < width;) {
      let n = buf[p++]
      if (n > 128) { n -= 128; line.fill(buf[p++], c * width + x, c * width + x + n) }
      else { line.set(buf.subarray(p, p + n), c * width + x); p += n }
      x += n
    }
    for (let x = 0; x < width; x++) {
      const f = line[3 * width + x] ? 2 ** (line[3 * width + x] - 136) : 0
      for (let c = 0; c < 3; c++) data[(y * width + x) * 3 + c] = line[c * width + x] * f
    }
  }
  return { width, height, data }
}

function encode(data, w, h) {
  const out = [Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`, 'latin1')]
  const line = new Uint8Array(w * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3, v = Math.max(data[i], data[i + 1], data[i + 2])
      if (v < 1e-32) { for (let c = 0; c < 4; c++) line[c * w + x] = 0; continue }
      let e = Math.floor(Math.log2(v)) + 1
      if (Math.round(v * 2 ** (8 - e)) > 255) e++
      for (let c = 0; c < 3; c++) line[c * w + x] = Math.round(data[i + c] * 2 ** (8 - e))
      line[3 * w + x] = e + 128
    }
    const bytes = [2, 2, w >> 8, w & 255]
    for (let c = 0; c < 4; c++) for (let x = 0, end = w; x < end;) {
      const at = c * w
      let run = 1
      while (x + run < end && run < 127 && line[at + x + run] === line[at + x]) run++
      if (run >= 4) { bytes.push(128 + run, line[at + x]); x += run; continue }
      const from = x
      while (x < end && x - from < 128) {
        if (x + 3 < end && line[at + x] === line[at + x + 1] && line[at + x] === line[at + x + 2] && line[at + x] === line[at + x + 3]) break
        x++
      }
      bytes.push(x - from, ...line.subarray(at + from, at + x))
    }
    out.push(Buffer.from(bytes))
  }
  return Buffer.concat(out)
}
