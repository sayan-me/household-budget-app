const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The PDF reader WebView loads a local HTML asset (with pdf.js beside it).
config.resolver.assetExts.push('html');
// Drizzle migrations import .sql files as strings via babel-plugin-inline-import.
config.resolver.sourceExts.push('sql');

module.exports = config;

// Web build, used only to test screens in a desktop browser (owner request,
// 6 Dec 2026). expo-sqlite's web version is a WebAssembly module that needs
// SharedArrayBuffer, which browsers only allow on cross-origin-isolated pages.
// Neither setting changes the iOS or Android app.
config.resolver.assetExts.push('wasm');
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  return middleware(req, res, next);
};
