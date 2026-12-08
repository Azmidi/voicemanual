# SmartManual: the voice manual as an Android app (Capacitor)

The app is the website, wrapped. It uses the **same** `index.html`, `img/`, `res/` and
`manuel/manuel.js` as the website: there is one codebase. A change to the manual or to
Manuel shows up in both after the next build.

What the app adds on top of the website:

| Need | How the app does it |
|---|---|
| Microphone asked once, then remembered | Native `RECORD_AUDIO` permission. Android remembers it; the MDM can pre-grant it so nobody is asked. |
| Listening and speaking that work in an app | Android's own speech recognizer and text-to-speech, plugged in by `app/src/native-bridge.js` under the same names Chrome uses, so `manuel.js` is unchanged. |
| Screen stays on for hands-free use | Kept awake while the app is open (turn off with `"keepAwake": false` in `app/config.json`). |
| Works offline | The whole manual (text, pictures, PDF) is inside the app. With no network, Manuel answers by searching the manual on the device. |
| No AI key on devices | The app only talks to the assistant server (`proxy/`). The personal-key option is hidden and the app never calls Google directly. |

## Files

```
capacitor.config.json   app name and id
package.json            build commands
app/config.json         assistant server address and app settings
app/src/native-bridge.js native mic, voice, keep-screen-on
app/test/               automated check (npm test)
scripts/build-www.mjs   copies the website into www/ for the app
android/                the Android project (open it in Android Studio)
```

`www/` is generated: never edit it.

## One-time setup on the build computer

1. Install **Node.js 22 LTS** (https://nodejs.org).
2. Install **Android Studio** (https://developer.android.com/studio). On first start, let it
   install the Android SDK. It includes the Java version Gradle needs (JDK 21).
3. In this folder run:
   ```
   npm install
   ```

## Set the assistant server address

Edit `app/config.json`:

```json
"proxyUrl": "https://manuel.yourcompany.internal/api/ask"
```

or set it only for one build: `MANUEL_PROXY_URL=https://…/api/ask npm run apk:release`.

It must be a full `https://` address that the phones can reach (company Wi-Fi or VPN).
On the server, add the app to `proxy/.env`:

```
ALLOWED_ORIGINS=https://localhost,capacitor://localhost
```

(`https://localhost` is the Android app, `capacitor://localhost` a future iOS app. Then
restart the server.) The address is not a secret: the key stays on the server.

## Build

| Command | Result |
|---|---|
| `npm run build:web` | Copies the website into `www/` (no Android tools needed) |
| `npm run android` | Builds and opens the project in Android Studio, where you can run it on a phone with USB debugging |
| `npm run apk:debug` | Test APK: `android/app/build/outputs/apk/debug/app-debug.apk` |
| `npm run apk:release` | Release APK: `android/app/build/outputs/apk/release/` |

The first build downloads the Motorola page scripts (`docportal.js`, `mark.js`) into
`app/vendor/` so the manual works offline. If the build computer is offline it warns and
keeps loading them from the internet. Use `node scripts/build-www.mjs --strict` to make
that warning stop the build.

GitHub also builds a test APK on every change (Actions tab, **Android app**, Artifacts).

**Before each release** raise `versionCode` (and `versionName`) in
`android/app/build.gradle`. The MDM only updates devices when `versionCode` goes up.

### Signing

Release APKs must be signed with the **same key every time**, or devices refuse the
update. Two options; agree one with Sanmina:

- **Sanmina signs** (common with MDM): build with `npm run apk:release` without a keystore.
  You get `app-release-unsigned.apk`; send that and they sign it with the company key.
- **We sign**: get the keystore from Sanmina (or create one and give them a copy to keep).
  Copy `android/keystore.properties.example` to `android/keystore.properties` and fill it
  in, or set `VM_KEYSTORE_FILE`, `VM_KEYSTORE_PASSWORD`, `VM_KEY_ALIAS`, `VM_KEY_PASSWORD`.
  Never commit the keystore or its passwords.

## What Sanmina needs to provide or set up

1. **Device OS.** Confirm the devices are Android, and which version. The app needs
   Android 7.0 or newer. If some are iPhones, see "iOS" below.
2. **Signing.** Who holds the release signing key (see above). The package name is
   `app.smartmanual` (app name "SmartManual"). It can't change later without
   reinstalling on every device. It only has to be unique: it doesn't need to be a
   domain the company owns, because the app isn't published on Google Play.
3. **Distribution.** Upload the signed APK to the MDM as a private / in-house app
   (for Android Enterprise: "managed Google Play private app" or the MDM's own
   in-house app store) and assign it to the technicians' devices.
4. **Microphone permission.** Set the app's runtime permission policy to auto-grant
   `RECORD_AUDIO` (Android Enterprise "permission grant state: granted"), so
   technicians are never asked. Without it, each technician taps Allow once.
5. **Speech services.** Listening uses the device's speech recognition service (on most
   devices the Google app / "Speech Recognition and Synthesis by Google"). Many MDM
   profiles disable the Google app: it must stay enabled. Voice also needs a text-to-speech
   engine (usually preinstalled). Optional: pre-download the English offline speech pack
   so listening also works without a network.
6. **Network to the assistant server.** Devices need to reach the server's `https://`
   address (company Wi-Fi or VPN, per-app VPN is fine). If the server uses a certificate
   from the company's own certificate authority, push that CA certificate to devices.
   The app trusts CA certificates installed by the MDM (see
   `android/app/src/main/res/xml/network_security_config.xml`).
7. **Updates.** Each new manual or app version is a new APK with a higher `versionCode`,
   pushed through the MDM the same way.

## Known limits to check on a real device

- Android plays a short beep each time it starts listening. Manuel restarts listening
  after each pause, so expect a beep now and then while the mic is on. Turning the mic off
  stops it.
- While resting (after 15 quiet minutes) Manuel keeps listening for "Hey Manuel". On
  phones this uses some battery; turn the mic off when done.
- The fonts the website loads from Google Fonts are not packed into the app. Offline,
  the page uses the phone's own fonts (Roboto on Android), which looks almost the same.
- Updating the manual needs a new app version. Downloading manual updates inside the app
  is possible later if needed.

## iOS later

The same code supports iPhones. On a Mac with Xcode:

```
npm install @capacitor/ios
npx cap add ios
npm run sync
npx cap open ios
```

Then add to `ios/App/App/Info.plist`: `NSMicrophoneUsageDescription` and
`NSSpeechRecognitionUsageDescription` (one sentence each saying it is for the voice
assistant). Distribution would be through Apple Business Manager / the MDM with an Apple
Developer Enterprise or Custom App setup, which Sanmina would need to arrange.
