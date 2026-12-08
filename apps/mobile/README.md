# Smart Lamp Control App

A modern React Native mobile application for controlling Wi-Fi smart lamps with ESP backend. Built with Expo, featuring a beautiful dark theme with neon glows inspired by Philips Hue and Xiaomi Home.

## Features

- **Device Discovery & Pairing**: Scan and connect Wi-Fi smart lamps on your network
- **Smart Controls**: Color wheel, brightness slider, and preset scenes
- **Room Management**: Organize lamps into rooms and control them together
- **Scheduling**: Create automated schedules for individual lamps or entire rooms
- **Optimistic UI**: Instant feedback with automatic error recovery
- **Modern Design**: Dark theme with neon accents and smooth animations

## Tech Stack

- **React Native** with Expo SDK 54
- **NativeBase** for UI components
- **React Navigation** for routing (tabs + stack)
- **AsyncStorage** for local data persistence
- **Lottie** for animations
- **Axios** for API calls
- **React Context** for state management
- **TypeScript** for type safety

## Project Structure

```
├── app/                    # Expo Router pages
│   ├── (tabs)/            # Bottom tab navigation
│   ├── device/            # Device control pages
│   ├── room/              # Room detail pages
│   └── ...
├── screens/               # Screen components
├── components/            # Reusable UI components
├── context/               # React Context providers
├── services/              # API and storage services
├── theme/                 # Theme configuration
├── types/                 # TypeScript type definitions
└── assets/               # Images and Lottie animations
```

## Setup

### Prerequisites

- Node.js 18+ and npm
- Expo CLI
- iOS Simulator (macOS) or Android Emulator

### Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```

3. Configure environment variables in `.env`:
   ```
   EXPO_PUBLIC_API_URL=http://192.168.1.100
   ```
   Replace with your ESP backend URL.

### Running the App

```bash
npm run dev
```

This will start the Expo development server. You can then:
- Press `i` for iOS simulator
- Press `a` for Android emulator
- Scan QR code with Expo Go app on physical device

## API Integration

The app expects your ESP backend to implement the following REST API endpoints:

### Lamps & Devices
- `GET /api/lamps` - List all lamps
- `GET /api/lamp?id=<id>` - Get single lamp
- `POST /api/lamp/toggle` - Toggle lamp on/off
- `POST /api/lamp/update` - Update color/brightness
- `GET /api/devices` - Discover devices on network
- `POST /api/device/rename` - Rename device
- `POST /api/device/remove` - Remove device

### Rooms
- `GET /api/rooms` - List all rooms
- `GET /api/room?name=<name>` - Get room details
- `POST /api/room/add` - Create room
- `POST /api/room/link` - Link lamp to room
- `POST /api/room/control` - Control all lamps in room

### Schedules
- `GET /api/schedules` - List all schedules
- `POST /api/schedule/add` - Create schedule
- `POST /api/schedule/update` - Update schedule
- `POST /api/schedule/delete` - Delete schedule
- `POST /api/schedule/toggle` - Enable/disable schedule

### Scenes
- `GET /api/scenes/presets` - Get preset scenes
- `POST /api/scenes/apply` - Apply scene to lamp/room

All responses should follow this format:
```json
{
  "status": "success" | "error",
  "data": <payload>,
  "message": "optional message"
}
```

## App Flow

1. **Splash Screen** - Animated lamp pull on app launch
2. **Onboarding** - 4-page introduction (shown once)
3. **Discovery** - Scan and pair Wi-Fi smart lamps
4. **Dashboard** - View and control all lamps and rooms
5. **Device Control** - Color wheel, brightness, scenes
6. **Schedules** - Automated lighting schedules
7. **Settings** - App configuration and preferences

## Key Features

### Optimistic UI
The app updates the UI immediately when you interact with controls, then syncs with the backend. If the backend request fails, it automatically reverts the change and shows a toast notification.

### Polling
While on the dashboard or lamp list, the app polls the backend every 3 seconds to keep lamp states in sync.

### Persistent Storage
- `hasSeenOnboarding` - Flag to show onboarding only once
- `lastPairedDevice` - Last successfully paired device

## Design System

### Colors
- **Background**: `#0B0F14` to `#11151A` (gradient)
- **Primary Neon**: `#6BFFEA` (teal-cyan)
- **Accent Pink**: `#FF5CAA`
- **Neon Blue**: `#5EA9FF`
- **Soft Orange**: `#FFB86B`
- **Card Background**: `rgba(255,255,255,0.03)`

### Typography
- System default font
- Bold weights for headings
- Line spacing: 150% for body, 120% for headings

### Animations
- Duration: 350-600ms
- Easing: cubic-bezier(0.2, 0.8, 0.2, 1)
- Subtle scale transforms on button press
- Neon glow effects on active states

## Development

### Type Checking
```bash
npm run typecheck
```

### Linting
```bash
npm run lint
```

### Build for Web
```bash
npm run build:web
```

## Troubleshooting

### Cannot connect to backend
- Ensure your phone and ESP device are on the same Wi-Fi network
- Verify the `EXPO_PUBLIC_API_URL` in `.env` is correct
- Check that your ESP backend is running and accessible

### Devices not appearing during scan
- Check Wi-Fi connection
- Ensure ESP devices are powered on
- Verify backend `/api/devices` endpoint is working

### App crashes on startup
- Clear AsyncStorage: Delete and reinstall the app
- Check console logs for errors
- Ensure all dependencies are installed correctly

## License

MIT

## Contributing

Contributions are welcome! Please open an issue or submit a pull request.
