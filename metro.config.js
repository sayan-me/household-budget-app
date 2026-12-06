const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The PDF reader WebView loads a local HTML asset (with pdf.js beside it).
config.resolver.assetExts.push('html');
// Drizzle migrations import .sql files as strings via babel-plugin-inline-import.
config.resolver.sourceExts.push('sql');

module.exports = config;
