# NexusERP Mobile Client

NexusERP is a modern, high-density Enterprise Resource Planning mobile application built with React Native and Expo. It provides a comprehensive suite of tools for managing Sales, Inventory, HR, and Finance.

## 🚀 Features

- **Authentication**: JWT-based login with biometric support (Fingerprint/FaceID).
- **Dashboard**: Real-time KPIs, quick actions, and recent activity feed.
- **Inventory**: Full product management with stock tracking and image support.
- **Sales Orders**: Create and manage orders with real-time stock updates.
- **HR & Payroll**: Employee directory, attendance tracking, and salary slip management.
- **Finance**: Expense tracking, invoice monitoring, and ledger history.
- **Offline Mode**: Automatic offline detection with cached data visibility.
- **Design System**: Premium "Nexus Navy" theme with Dark Mode support.
- **Performance**: Optimized lists with infinite scrolling and skeleton loaders.

## 🛠️ Technology Stack

- **Framework**: React Native (Expo SDK 51)
- **Language**: TypeScript
- **State Management**: Redux Toolkit + Redux Persist
- **Navigation**: React Navigation (Stack + Bottom Tabs)
- **Networking**: Axios with Interceptors
- **Forms**: React Hook Form + Yup Validation
- **Styling**: Native StyleSheet with Design Tokens

## 📂 Project Structure

```
client-mobile/
├── App.tsx             # Root Application Entry
├── src/
│   ├── api/            # API Service Layer (Axios)
│   ├── components/     # Reusable UI Components
│   ├── hooks/          # Custom Typed Hooks
│   ├── navigation/     # App Navigation Stacks
│   ├── screens/        # Feature-specific Screen Components
│   ├── services/       # Native Modules (Biometrics, Notifications)
│   ├── store/          # Redux Store & Feature Slices
│   ├── theme/          # Design Tokens (Colors, Typography)
│   └── utils/          # Constants, Formatters, Validators
```

## 🏁 Getting Started

1. **Install Dependencies**:
   ```bash
   cd client-mobile
   npm install
   ```

2. **Environment Configuration**:
   Update `src/utils/constants.ts` with your backend server URL (default: `http://localhost:5001/api`).

3. **Start Development Server**:
   ```bash
   npm run start
   ```

4. **Run on Device**:
   - Install **Expo Go** on your iOS/Android device.
   - Scan the QR code from the terminal.

## 📝 Scripts

- `npm run start`: Starts the Expo development server.
- `npm run ios`: Runs the app on iOS simulator.
- `npm run android`: Runs the app on Android emulator.
- `npm run lint`: Checks for code quality issues.
- `npm run type-check`: Validates TypeScript types.

---

Designed and Developed by Antigravity for NexusERP.
