# Mobile test through ngrok

The API Gateway is the only public entry point for the driver app, admin web,
and simulator. Do not expose individual services on ports 8081-8088 to a test
device.

## 1. Start the backend

Start Docker Desktop, then run this in `vector-backend`:

```powershell
docker compose up --build
```

The mobile client uses these Gateway routes:

| Purpose | Gateway route |
| --- | --- |
| HTTP API | `/api/...` |
| Driver GPS socket | `/location/socket.io` |
| Driver dispatch socket | `/dispatch/socket.io` |

## 2. Publish the Gateway

Install the official native ngrok agent and save its authtoken locally. Do not
commit the authtoken or any `.env.local` file.

```powershell
ngrok config add-authtoken <YOUR_TOKEN>
ngrok http 8080
```

Copy the HTTPS URL printed by ngrok, for example
`https://example.ngrok.app`.

## 3. Configure clients

Create `vector-driver-app/.env.local`:

```dotenv
EXPO_PUBLIC_API_GATEWAY_URL=https://example.ngrok.app
```

For the local admin web, create `vector-admin-web/.env.local`:

```dotenv
API_GATEWAY_URL=http://localhost:8080
NEXT_PUBLIC_API_BASE_URL=/api
NEXT_PUBLIC_API_GATEWAY_URL=https://example.ngrok.app
```

Restart Metro with a clean cache after changing the public URL:

```powershell
npx expo start --clear --port 9090
```

`EXPO_PUBLIC_*` values are bundled into the app. They must contain no secrets.

### EAS Preview builds

`.env` and `.env.local` are not uploaded to the EAS cloud build because they
are gitignored. Configure the public Gateway URL in EAS before building a
Preview APK:

```powershell
eas env:set preview --name EXPO_PUBLIC_API_GATEWAY_URL --value https://example.ngrok.app --visibility plaintext
eas build --platform android --profile preview
```

The driver app does not read `NEXT_API_GATEWAY` or
`NEXT_PUBLIC_API_GATEWAY_URL`; those names are for Next.js applications.

## 4. Test a route of at least 1 km

1. Install a native development build (`npx expo run:android`) after the
   location configuration changes. Expo Go cannot validate Android background
   tracking.
2. Turn on mobile data and turn off Wi-Fi, then log in as a driver and switch
   to `AVAILABLE`.
3. Confirm both `location` and `dispatch` sockets connect in the app logs.
4. Travel a GPS route of at least 1 km, first with the app foregrounded and
   then backgrounded for at least five minutes.
5. From the admin dashboard or simulator, confirm location updates, a manifest
   offer, and one accept/reject response.

The test passes when the final GPS point is persisted through the Gateway,
socket reconnection occurs after a temporary network interruption, and the
app still posts background location while it is not foregrounded.
