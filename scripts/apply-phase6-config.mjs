// StudySprint Phase 6: app.json aur package.json ko safely update karta hai (baaki fields jaisi hain waisi rehti hain).
// Chalane ka tareeka (project folder se):   node scripts/apply-phase6-config.mjs
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const APP_JSON = 'app.json';
const PKG_JSON = 'package.json';
const IMG = './assets/images/';
const PAPER = '#F6F5F2';
const PAPER_DARK = '#161614';

const log = (msg) => console.log(msg);

if (!existsSync(APP_JSON)) {
  console.error('app.json nahi mila. Ye script C:\\Dev\\rn-new (project folder) se chalao.');
  process.exit(1);
}

// ---------------------------------------------------------------- app.json
const config = JSON.parse(readFileSync(APP_JSON, 'utf8'));
const expo = config.expo ?? (config.expo = {});

expo.name = 'StudySprint';
expo.userInterfaceStyle = 'automatic'; // iPhone par dark mode ke liye zaroori
expo.icon = `${IMG}studysprint-icon.png`;

expo.ios = { ...(expo.ios ?? {}), bundleIdentifier: 'com.pookie.studysprint' };
expo.android = {
  ...(expo.android ?? {}),
  package: 'com.pookie.studysprint',
  adaptiveIcon: {
    ...(expo.android?.adaptiveIcon ?? {}),
    foregroundImage: `${IMG}studysprint-adaptive-foreground.png`,
    monochromeImage: `${IMG}studysprint-monochrome.png`,
    backgroundColor: PAPER,
  },
};

// Splash: naye template mein expo-splash-screen plugin, purane mein expo.splash.
const splashPluginConfig = {
  image: `${IMG}studysprint-splash.png`,
  imageWidth: 200,
  resizeMode: 'contain',
  backgroundColor: PAPER,
  dark: { image: `${IMG}studysprint-splash-dark.png`, backgroundColor: PAPER_DARK },
};

const plugins = Array.isArray(expo.plugins) ? expo.plugins : [];
const splashIndex = plugins.findIndex((p) => (Array.isArray(p) ? p[0] : p) === 'expo-splash-screen');
if (splashIndex >= 0) {
  plugins[splashIndex] = ['expo-splash-screen', splashPluginConfig];
  expo.plugins = plugins;
  delete expo.splash;
} else {
  expo.splash = {
    image: splashPluginConfig.image,
    resizeMode: 'contain',
    backgroundColor: PAPER,
    dark: { image: `${IMG}studysprint-splash-dark.png`, backgroundColor: PAPER_DARK },
  };
}

writeFileSync(APP_JSON, JSON.stringify(config, null, 2) + '\n');
log('app.json: name, icon, userInterfaceStyle=automatic, splash, bundle id/package set.');

// ---------------------------------------------------------------- package.json: "npm test"
if (existsSync(PKG_JSON)) {
  const pkg = JSON.parse(readFileSync(PKG_JSON, 'utf8'));
  pkg.scripts = {
    ...(pkg.scripts ?? {}),
    test: [
      'tsx --test',
      'src/domain/domain.test.ts',
      'src/engine/session-engine.test.ts',
      'src/viewmodels/create-session-logic.test.ts',
      'src/viewmodels/session-screens-logic.test.ts',
      'src/viewmodels/home-settings-logic.test.ts',
      'src/viewmodels/history-analytics-logic.test.ts',
    ].join(' '),
  };
  writeFileSync(PKG_JSON, JSON.stringify(pkg, null, 2) + '\n');
  log('package.json: "npm test" script add ho gayi (tsx chahiye: npm install --save-dev tsx).');
}

// ---------------------------------------------------------------- leftover dev screen
const leftover = 'src/app/foundation-check.tsx';
if (existsSync(leftover)) {
  rmSync(leftover);
  log('Hata diya: src/app/foundation-check.tsx (Phase 1-3 ki temporary dev screen).');
}

log('Done. Ab: npx expo start --tunnel -c');
