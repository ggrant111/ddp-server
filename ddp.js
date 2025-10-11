// ddp.js
import dgram from "dgram";

const HEADER_LEN = 10;
const MAX_PAYLOAD = 1440; // safe UDP payload size (~480 RGB pixels)
const DDP_PORT = 4048;

// DDP flag bits
const VER1 = 0x40; // version 1
const PUSH = 0x01; // push/final-chunk flag

const socket = dgram.createSocket("udp4"); // reuse socket for smooth streaming

// State for sequence numbering and connection status (mirrors ledfx behavior)
let _frameCount = 0;
let _connectionWarning = false;

/**
 * Create a DDP packet (single chunk)
 */
export function createDdpPacket({
  rgbBuffer,
  offset = 0,
  dataType = 0x01,
  outputId = 0x01,
  flags = VER1,
  sequence = 0x00,
}) {
  const payload = Buffer.isBuffer(rgbBuffer) ? rgbBuffer : Buffer.from(rgbBuffer);
  const header = Buffer.alloc(HEADER_LEN);

  header[0] = flags;
  header[1] = sequence; // sequence number (rotating)
  header[2] = dataType; // 0x01 = RGB
  header[3] = outputId; // output channel
  header.writeUInt32BE(offset >>> 0, 4); // byte offset
  header.writeUInt16BE(payload.length, 8); // payload length

  return Buffer.concat([header, payload]);
}

/**
 * Send DDP packet(s) to a device, automatically chunking
 */
export async function sendDdpFrame({
  host,
  rgbBuffer,
  port = DDP_PORT,
  chunkSize = MAX_PAYLOAD,
  dataType = 0x01,
  outputId = 0x01,
  baseOffset = 0,
}) {
  if (!rgbBuffer || rgbBuffer.length === 0) return;

  const totalLength = rgbBuffer.length;
  let offset = Number(baseOffset) || 0;

  // increment frame counter and compute a rotating sequence like ledfx (1..15)
  _frameCount += 1;
  const sequence = (_frameCount % 15) + 1;

  // helper to await socket.send and surface errors
  const sendUdp = (packet, port, host) =>
    new Promise((resolve, reject) => {
      socket.send(packet, 0, packet.length, port, host, (err) => {
        if (err) return reject(err);
        resolve();
      });
    });

  try {
    while (offset < totalLength) {
      const end = Math.min(offset + chunkSize, totalLength);
      const chunk = rgbBuffer.slice(offset, end);
      const last = end >= totalLength;
      const flags = VER1 | (last ? PUSH : 0);

      const packet = createDdpPacket({
        rgbBuffer: chunk,
        offset,
        dataType,
        outputId,
        flags,
        sequence,
      });

      await sendUdp(packet, port, host);
      offset = end;
    }

    // If we previously had a connection warning and sends now succeed, log reconnection
    if (_connectionWarning) {
      console.info(`DDP connection to ${host}:${port} re-established.`);
      _connectionWarning = false;
    }
  } catch (err) {
    // Log a warning only once (mirror ledfx behavior)
    if (!_connectionWarning) {
      console.warn(`Error sending DDP to ${host}:${port}:`, err.message || err);
      _connectionWarning = true;
    }
    // rethrow so callers can decide how to handle
    throw err;
  }
}

/**
 * Stream frames at a target FPS
 */
export function startDdpStream({
  host,
  getFrame,
  fps = 40,
  port = DDP_PORT,
  chunkSize = MAX_PAYLOAD,
}) {
  const frameInterval = 1000 / fps;
  let running = true;

  async function loop() {
    while (running) {
      try {
        const rgbBuffer = await getFrame();
        if (rgbBuffer) {
          await sendDdpFrame({ host, rgbBuffer, port, chunkSize });
        }
      } catch (err) {
        // swallow here: sendDdpFrame already logged and set connection state
      }

      await new Promise((r) => setTimeout(r, frameInterval));
    }
  }

  loop();

  return () => {
    running = false;
  };
}

export function closeSocket() {
  try {
    socket.close();
  } catch (e) {
    // ignore
  }
}
