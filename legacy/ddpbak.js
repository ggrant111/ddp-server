import dgram from "dgram";

// ddp.js
// ddp.js
export function createDdpPacket({
  rgbBuffer,
  offset = 0,
  dataType = 0x01,
  outputId = 0x01,
}) {
  const payload = Buffer.isBuffer(rgbBuffer)
    ? rgbBuffer
    : Buffer.from(rgbBuffer);
  const header = Buffer.alloc(10);
  header[0] = 0x41; // 0x40 (PUSH) | 0x01 (VER1)
  header[1] = 0x00;
  header[2] = dataType;
  header[3] = outputId;
  header.writeUInt32BE(offset >>> 0, 4);
  header.writeUInt16BE(payload.length, 8);
  return Buffer.concat([header, payload]);
}

export async function sendUdp({ host, port = 4048, packet }) {
  return new Promise((resolve, reject) => {
    const sock = dgram.createSocket("udp4");
    sock.send(packet, port, host, (err) => {
      sock.close();
      if (err) reject(err);
      else resolve();
    });
  });
}
