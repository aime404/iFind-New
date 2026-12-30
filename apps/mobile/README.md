# iFind Mobile App (Expo — Android & iOS)

## Prerequisites
- Node.js 24+ and npm
- Running iFind FastAPI backend (e.g., `uvicorn app.main:app --host 0.0.0.0 --port 8000`)
- **Expo Go** installed on a physical Android or iOS device on the same Wi-Fi network as your development machine

## Physical Phone Testing (When Simulators Are Unavailable)
1. Find your computer's local LAN IP address (e.g., `192.168.1.50`):
   ```bash
   ipconfig getifaddr en0
   ```
2. Start the FastAPI backend bound to `0.0.0.0`:
   ```bash
   cd backend && .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```
3. Install dependencies and launch Expo with your LAN API URL:
   ```bash
   cd apps/mobile
   npm install
   EXPO_PUBLIC_API_BASE_URL="http://<YOUR_LAN_IP>:8000/api/v1" npx expo start --lan
   ```
4. Open **Expo Go** on your Android or iOS phone and enter the `exp://<YOUR_LAN_IP>:8081` development URL printed by Expo CLI.
5. Verify on device:
   - **Profile tab:** Register or sign in (tokens persist in `expo-secure-store`), verify email/institutional eligibility, and switch `EN` / `RW` / `FR` language.
   - **Report tab:** Submit a lost/found item and test Camera & Gallery permissions via `expo-image-picker`.
   - **Search tab:** Browse/filter campus items, inspect advisory matches, submit a private claim, and start a conversation.
   - **Messages & Home tabs:** Send private messages, view notifications, mark read, and confirm handovers.
