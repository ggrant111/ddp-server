/**
 * Application configuration
 */
export const config = {
  server: {
    port: process.env.PORT || 8787,
    host: process.env.HOST || "localhost",
  },
  ddp: {
    port: 4048,
    dataType: 0x01,
    outputId: 0x01,
  },
  rendering: {
    fps: 30,
    frameInterval: 1000 / 30,
  },
  storage: {
    dataDir: "./data",
    files: {
      devices: "devices.json",
      virtuals: "virtuals.json",
      scenes: "scenes.json",
      schedules: "schedules.json",
      schedulerState: "scheduler_state.json",
      active: "active.json",
    },
  },
  cors: {
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    headers: ["Content-Type", "Authorization"],
    privateNetwork: true,
  },
  webhooks: {
    // Optional: set to a URL to receive stream change notifications
    streamsUrl: process.env.STREAMS_WEBHOOK_URL || null,
    secret: process.env.STREAMS_WEBHOOK_SECRET || null,
  },
};
