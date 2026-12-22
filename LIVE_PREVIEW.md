# IRONX Live Preview

## Start Metro
```bash
npm run start:dev-client
```

Open the IRONX Development Client and connect to Metro on the same Wi-Fi network.

## First development build
After EAS quota resets:

```bash
EAS_SKIP_AUTO_FINGERPRINT=1 npx eas-cli build --platform android --profile development
```

The regular installed APK cannot use Fast Refresh. Install the Development Client build once first.

JavaScript and TypeScript changes can then appear through Fast Refresh. Native dependency and Android configuration changes still require rebuilding.
