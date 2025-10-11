# DDP Virtual Bridge - Code Index

## Overview

A Node.js/Express server for managing and streaming real-time lighting effects to DDP-compatible devices (like WLED). Supports virtual devices, scenes, schedules, and a browser dashboard.

## Architecture

### Core Components

#### 1. **server.js** - Main Application Server

- **Purpose**: Express server with REST API and real-time rendering loop
- **Key Features**:
  - CORS-enabled API endpoints
  - 30 FPS rendering loop for LED effects
  - Device and virtual device management
  - Scene activation and scheduling
  - Real-time DDP packet transmission

#### 2. **ddp.js** - DDP Protocol Implementation

- **Purpose**: UDP packet creation and transmission for DDP protocol
- **Functions**:
  - `createDdpPacket()` - Creates DDP protocol packets
  - `sendDdpFrame()` - Sends a full RGB frame (chunks automatically) to a device
  - `startDdpStream()` - Stream frames from an async getter at a target FPS
  - `closeSocket()` - Close the shared UDP socket

#### 3. **effects.js** - LED Effect Engine

- **Purpose**: Real-time LED effect rendering system
- **Features**:
  - 20+ built-in effects (solid, rainbow, fire, etc.)
  - HSV color space support
  - Parameterized effects with UI metadata
  - Frame buffer management

#### 4. **storage.js** - Data Persistence

- **Purpose**: JSON file-based storage with retry logic
- **Features**:
  - Device and virtual device storage
  - Atomic file operations with Windows EPERM retry
  - CRUD operations for data entities

#### 5. **scheduler.js** - Task Scheduling System

- **Purpose**: Time-based effect activation
- **Features**:
  - One-time, daily, and interval scheduling
  - State persistence with retry logic
  - Effect duration management

#### 6. **scenes.js** - Scene Management

- **Purpose**: Multi-device effect coordination
- **Features**:
  - Scene creation and management
  - Multi-target effect activation
  - Scene persistence

### Frontend

#### 7. **public/index.html** - Web Dashboard

- **Purpose**: Browser-based control interface
- **Features**:
  - Real-time device status
  - Effect parameter controls
  - Scene management
  - Schedule configuration

#### 8. **public/app.js** - Frontend Application

- **Purpose**: Client-side JavaScript for dashboard
- **Features**:
  - API communication
  - Real-time updates
  - UI state management

#### 9. **public/styles.css** - Styling

- **Purpose**: Dashboard visual design

## Data Structure

### Files in `/data/`:

- **devices.json** - Physical LED device configurations
- **virtuals.json** - Virtual device definitions
- **scenes.json** - Scene configurations
- **schedules.json** - Scheduled tasks
- **scheduler_state.json** - Scheduler execution state
- **active.json** - Currently active effects

### Device Schema:

```json
{
  "id": "string",
  "name": "string",
  "ip": "string",
  "numLeds": "number"
}
```

### Virtual Device Schema:

```json
{
  "id": "string",
  "name": "string",
  "segments": [
    {
      "deviceId": "string",
      "start": "number",
      "stop": "number"
    }
  ]
}
```

### Scene Schema:

```json
{
  "id": "string",
  "name": "string",
  "entries": [
    {
      "targetType": "device|virtual",
      "targetId": "string",
      "effectId": "string",
      "params": "object"
    }
  ]
}
```

## API Endpoints

### Devices

- `GET /api/devices` - List all devices
- `POST /api/devices` - Create device
- `GET /api/devices/:id` - Get device details
- `PUT /api/devices/:id` - Update device
- `DELETE /api/devices/:id` - Delete device

### Virtuals

- `GET /api/virtuals` - List virtual devices
- `POST /api/virtuals` - Create virtual device
- `GET /api/virtuals/:id` - Get virtual device details
- `PUT /api/virtuals/:id` - Update virtual device
- `DELETE /api/virtuals/:id` - Delete virtual device

### Effects

- `GET /api/effects` - List available effects
- `POST /api/effects/:id/render` - Render effect preview

### Scenes

- `GET /api/scenes` - List scenes
- `POST /api/scenes` - Create scene
- `GET /api/scenes/:id` - Get scene details
- `PUT /api/scenes/:id` - Update scene
- `DELETE /api/scenes/:id` - Delete scene
- `POST /api/scenes/:id/activate` - Activate scene

### Schedules

- `GET /api/schedules` - List schedules
- `POST /api/schedules` - Create schedule
- `PUT /api/schedules/:id` - Update schedule
- `DELETE /api/schedules/:id` - Delete schedule

### Control

- `POST /api/apply` - Apply effect to target
- `POST /api/stop` - Stop effect on target
- `GET /api/active` - Get active effects

## Key Features

### 1. Real-time Rendering

- 30 FPS rendering loop
- Frame buffer management
- Multi-device synchronization

### 2. Virtual Devices

- Combine multiple physical devices
- Segment-based LED mapping
- Unified effect application

### 3. Scene System

- Multi-target effect coordination
- One-click scene activation
- Persistent scene storage

### 4. Scheduling

- One-time, daily, and interval scheduling
- Effect duration management
- State persistence

### 5. Effect Engine

- 20+ built-in effects
- Parameterized controls
- HSV color space support
- Real-time preview

### 6. Web Dashboard

- Real-time status updates
- Parameter controls
- Scene management
- Schedule configuration

## Dependencies

### Runtime

- **express**: Web server framework
- **Node.js**: JavaScript runtime

### Development

- **ES Modules**: Modern JavaScript module system
- **UDP**: Network communication protocol

## File Structure

```
ddp-server/
├── server.js          # Main application server
├── ddp.js             # DDP protocol implementation
├── effects.js         # LED effect engine
├── storage.js         # Data persistence layer
├── scheduler.js       # Task scheduling system
├── scenes.js          # Scene management
├── serverbak.js       # Server backup
├── package.json       # Dependencies and scripts
├── README.md          # Project documentation
├── CODE_INDEX.md      # This file
├── data/              # JSON data storage
│   ├── devices.json
│   ├── virtuals.json
│   ├── scenes.json
│   ├── schedules.json
│   ├── scheduler_state.json
│   └── active.json
└── public/            # Web dashboard
    ├── index.html
    ├── app.js
    ├── styles.css
    └── appbak.js
```

## Recent Improvements

### File Permission Fixes

- Added retry logic for Windows EPERM errors
- Implemented atomic file operations
- Enhanced error handling for file locking issues

### Code Formatting

- Standardized to double quotes
- Improved code formatting and readability
- Enhanced error handling patterns

## Usage

### Start Server

```bash
npm run start
```

### Access Dashboard

Open browser to `http://localhost:8787`

### API Usage

All endpoints return JSON and support CORS for cross-origin requests.

## Notes

- Server runs on port 8787 by default
- DDP protocol uses UDP port 4048
- All data persisted in JSON files
- Real-time rendering at 30 FPS
- Supports unlimited devices and virtual devices
