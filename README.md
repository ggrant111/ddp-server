# DDP Virtual Bridge - Modular Architecture

A Node.js/Express server for managing and streaming real-time lighting effects to DDP-compatible devices (like WLED). Features a modular, maintainable architecture with separated concerns.

## 🏗️ Architecture

### Backend Structure

```
src/
├── config/           # Configuration management
│   └── index.js
├── middleware/       # Express middleware
│   ├── cors.js
│   └── errorHandler.js
├── services/         # Business logic layer
│   ├── deviceService.js
│   ├── virtualService.js
│   ├── effectService.js
│   ├── sceneService.js
│   ├── scheduleService.js
│   └── renderService.js
├── routes/           # API route handlers
│   ├── devices.js
│   ├── virtuals.js
│   ├── effects.js
│   ├── scenes.js
│   ├── schedules.js
│   └── ddp.js
├── storage/          # Data persistence
│   └── index.js
├── effects/          # LED effects engine
│   └── index.js
├── ddp/              # DDP protocol
│   └── index.js
├── scheduler/        # Task scheduling
│   └── index.js
├── scenes/           # Scene management
│   └── index.js
└── server.js         # Main application server
```

### Frontend Structure

```
public/
├── js/
│   ├── api.js                    # API client
│   ├── app.js                    # Main application orchestrator
│   └── components/               # UI components
│       ├── DeviceManager.js
│       ├── VirtualManager.js
│       ├── EffectManager.js
│       ├── SceneManager.js
│       └── ScheduleManager.js
├── index.html
└── styles.css
```

## 🚀 Key Improvements

### 1. **Separation of Concerns**

- **Services**: Business logic separated from HTTP handling
- **Routes**: Clean API endpoints with proper error handling
- **Components**: Modular frontend with single responsibility
- **Middleware**: Reusable cross-cutting concerns

### 2. **Maintainability**

- Each module has a single responsibility
- Clear interfaces between layers
- Consistent error handling patterns
- Type-safe API client

### 3. **Scalability**

- Easy to add new features without affecting existing code
- Services can be easily unit tested
- Frontend components are reusable
- Configuration centralized

### 4. **Developer Experience**

- Clear file organization
- Consistent naming conventions
- Comprehensive error handling
- Modular frontend components

## 📦 Core Services

### DeviceService

Manages physical LED devices with validation and CRUD operations.

### VirtualService

Handles virtual device creation with segment validation and overlap detection.

### EffectService

Manages active effects and provides rendering capabilities.

### SceneService

Coordinates multi-device effect activation and scene management.

### ScheduleService

Handles time-based effect activation with various scheduling modes.

### RenderService

Real-time 30 FPS rendering loop with device frame composition.

## 🎨 Frontend Components

### DeviceManager

- Device CRUD operations
- Form validation
- Real-time updates

### VirtualManager

- Virtual device management
- Segment builder UI
- Device integration

### EffectManager

- Dynamic parameter controls
- Real-time effect application
- Target selection

### SceneManager

- Scene creation and activation
- Active state capture
- Multi-target coordination

### ScheduleManager

- Time-based scheduling
- Mode-specific UI
- Schedule management

## 🔧 Configuration

All configuration is centralized in `src/config/index.js`:

```javascript
export const config = {
  server: { port: 8787, host: "localhost" },
  ddp: { port: 4048, dataType: 0x01, outputId: 0x01 },
  rendering: { fps: 30 },
  storage: { dataDir: "./data" },
  cors: { origin: "*", methods: ["GET", "POST", "PUT", "DELETE"] },
};
```

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- DDP-compatible LED devices (WLED, etc.)

### Installation

```bash
npm install
```

### Development

```bash
npm run dev
```

### Production

```bash
npm start
```

### Access Dashboard

Open `http://localhost:8787` in your browser.

## 📡 API Endpoints

### Devices

- `GET /api/devices` - List all devices
- `POST /api/devices` - Create device
- `GET /api/devices/:id` - Get device details
- `PUT /api/devices/:id` - Update device
- `DELETE /api/devices/:id` - Delete device

### Virtual Devices

- `GET /api/virtuals` - List virtual devices
- `POST /api/virtuals` - Create virtual device
- `GET /api/virtuals/:id` - Get virtual device details
- `PUT /api/virtuals/:id` - Update virtual device
- `DELETE /api/virtuals/:id` - Delete virtual device

### Effects

- `GET /api/effects` - List available effects
- `GET /api/effects/active` - Get active effects
- `POST /api/effects/apply` - Apply effect to target
- `POST /api/effects/stop` - Stop effect on target

### Scenes

- `GET /api/scenes` - List scenes
- `POST /api/scenes` - Create scene
- `GET /api/scenes/:id` - Get scene details
- `PUT /api/scenes/:id` - Update scene
- `DELETE /api/scenes/:id` - Delete scene
- `POST /api/scenes/:id/activate` - Activate scene
- `POST /api/scenes/save-active` - Save current active state as scene

### Schedules

- `GET /api/schedules` - List schedules
- `POST /api/schedules` - Create schedule
- `GET /api/schedules/:id` - Get schedule details
- `PUT /api/schedules/:id` - Update schedule
- `DELETE /api/schedules/:id` - Delete schedule
- `POST /api/schedules/:id/toggle` - Toggle schedule enabled state

## 🎯 Features

### Real-time Rendering

- 30 FPS rendering loop
- Multi-device frame composition
- Virtual device segment mapping

### Effect Engine

- 20+ built-in effects
- HSV color space support
- Dynamic parameter controls
- Real-time preview

### Scene System

- Multi-target effect coordination
- One-click scene activation
- Active state capture

### Scheduling

- One-time, daily, and interval scheduling
- Effect duration management
- Scene-based scheduling

### Virtual Devices

- Combine multiple physical devices
- Segment-based LED mapping
- Overlap detection and validation

## 🔄 Migration from Monolithic

The refactored code maintains 100% API compatibility with the original monolithic version. All existing clients and integrations will continue to work without changes.

## 📝 Development

### Adding New Effects

1. Add effect definition to `effects.js`
2. Effect automatically appears in UI
3. Parameters are dynamically generated

### Adding New API Endpoints

1. Create service method in appropriate service
2. Add route handler in `routes/`
3. Register route in `server.js`

### Adding New UI Components

1. Create component class in `public/js/components/`
2. Register in `App` class
3. Add to HTML template

## 🐛 Troubleshooting

### Common Issues

- **Port conflicts**: Change port in `src/config/index.js`
- **File permissions**: Ensure write access to `data/` directory
- **Device connectivity**: Check IP addresses and network connectivity

### Debug Mode

Set `NODE_ENV=development` for detailed error messages.

## 📄 License

MIT License - see LICENSE file for details.
