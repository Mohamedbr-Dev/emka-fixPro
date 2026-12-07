# Emka FixPro, application mobile

Expo (React Native). Même API que l'application web.

```
npm install
npx expo start        # puis scanner le QR code avec Expo Go
npm test              # tests
npm run typecheck
npm run locales       # reprend les textes de l'application web
```

Serveur par défaut : `EXPO_PUBLIC_API_URL`. Il peut être changé dans l'application
(icône de réglages de l'écran de connexion), par exemple `192.168.1.18/django` pour
un serveur Docker sur le même réseau.

APK : `npx eas-cli build --platform android --profile preview` (compte Expo gratuit).
