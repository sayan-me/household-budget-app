const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The PDF reader WebView loads a local HTML asset (with pdf.js beside it).
config.resolver.assetExts.push('html');

module.exports = config;
