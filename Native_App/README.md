# MyDeepWork — Native Mobile App (Android & iOS)

A sleek, native mobile companion for **MyDeepWork** built with React Native and Expo SDK 52.

---

## 🚀 Highlights & Features

- **Production API Connected**: Direct integration with `https://mydeepwork.in/api` with automatic public IP detection and Bearer token session headers.
- **Identical Brand Palette & Design Language**:
  - Full **Light** and **Dark** modes matching the web application (`#F5F6F4` / `#0F1211` background, `#FFFFFF` / `#171B1A` panels).
  - **9 Dynamic Accent Colorways**: Forest Green (`#1E6B57` / `#4FB394`), Teal, Ocean Blue, Indigo, Plum, Rose, Terracotta, Amber, and Graphite.
- **Every Feature Built for Mobile**:
  1. **Lists & Tasks**: Dynamic list switching (Project Links, This Week, Ideas, custom lists), interactive custom checkboxes, starring, delete actions, filter tabs (All, Pending, Completed, Starred), and quick keyboard-friendly task addition.
  2. **Notes & Docs**: Searchable notes grid, starred filter, time-ago stamps, full-screen markdown editor modal with formatting toolbar (Bold, Italic, Headings, Lists, Quotes, Code snippets) and real-time word counter.
  3. **3-Pillar Daily Journal**: Health / Family / Work daily reflection, 12 interactive moods (😄 Great, 🙂 Good, 😌 Calm, 🙏 Grateful, 🥳 Celebrating, etc.), day navigation, and automatic saving.
  4. **CRM Pipeline**: Safety (Bleeding), Structure (Slipping), Scale (Stable), and Speed (Leading) stages, client cards, days left on plan, direct WhatsApp chat integration, and detail view.
  5. **AI Assistant**: Conversational DeepWork AI assistant powered by `https://mydeepwork.in/api/chat/message`, pre-configured deep work suggestions, and history reset.
  6. **Settings & Customization**: Seamless Light / Dark / System theme switcher, 9-accent color palette switcher with live preview, client public IP and connection status, and secure sign-out.
- **Native Touch & Haptics**: Integrated with `expo-haptics` for tactile feedback on toggles, stars, deletes, tab switches, and logins.
- **Full Offline-Safe State**: Fast token and session persistence via `@react-native-async-storage/async-storage`.

---

## 📱 How to Run the App

Navigate to `Native_App`:

```bash
cd Native_App
```

### 1. Start the Development Server
```bash
npm start
```
This launches the Expo Dev Server with an interactive QR code.

### 2. Run on Physical iPhone or Android Phone
1. Install **Expo Go** from the [Google Play Store](https://play.google.com/store/apps/details?id=host.exp.exponent) or [Apple App Store](https://apps.apple.com/app/expo-go/id982107779).
2. Scan the QR code displayed in the terminal:
   - On **Android**: Scan using the Expo Go app.
   - On **iOS**: Scan using the default Camera app and tap the Expo banner.

### 3. Run on Android Emulator
```bash
npm run android
```

### 4. Run on iOS Simulator (macOS)
```bash
npm run ios
```

---

## 🏗️ Project Architecture

```
Native_App/
├── App.js                     # Root component with SafeAreaProvider & dynamic StatusBar
├── app.json                   # Native bundle identifiers (in.mydeepwork.app), splash, icons
├── package.json               # Expo SDK 52, React 18, React Native 0.76 dependencies
├── babel.config.js            # Babel preset for Expo
└── src/
    ├── components/
    │   ├── AppHeader.js       # Top brand header with unread badge and quick actions
    │   ├── BottomNav.js       # Native bottom tab bar with haptics
    │   └── Toast.js           # Floating toast alert matching web design
    ├── context/
    │   └── AppContext.js      # Global state (Session, Board, Journal, CRM, Theme, Accents)
    ├── screens/
    │   ├── LoginScreen.js     # PIN Login (Name + PIN) & Team Login (Username + Password)
    │   ├── ListsScreen.js     # Lists, todos, checkboxes, filters, and new task input
    │   ├── NotesScreen.js     # Notes search, grid, and rich markdown editor modal
    │   ├── JournalScreen.js   # 3-pillar daily reflection & mood selector
    │   ├── CrmScreen.js       # Pipeline stages, client cards, WhatsApp quick chat
    │   ├── ChatScreen.js      # DeepWork AI chatbot assistant
    │   └── SettingsScreen.js  # Theme, 9 accent color swatches, IP info, Sign out
    ├── services/
    │   └── api.js             # Production API client (https://mydeepwork.in/api)
    ├── theme/
    │   └── colors.js          # Shared color tokens, Light/Dark palettes, 9 accent colorways
    └── utils/
        └── constants.js       # Stages, Moods, date formatters, and uid generator
```
