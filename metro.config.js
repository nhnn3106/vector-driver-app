const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// Exclude native Gradle/Kotlin build output inside node_modules (e.g.
// expo-modules-autolinking's Android plugin sources) from Metro's watcher.
// These directories churn during local Gradle builds and are irrelevant to
// the JS bundle; watching them causes ENOENT crashes on Windows because
// Metro's fallback file watcher (no Watchman) races with Gradle deleting
// and recreating files mid-scan.
const existingBlockList = config.resolver.blockList
  ? [].concat(config.resolver.blockList)
  : [];

config.resolver.blockList = [
  ...existingBlockList,
  /node_modules[\/\\].*[\/\\]android[\/\\].*[\/\\](\.gradle|\.kotlin|bin|build)[\/\\].*/,
];

module.exports = config;
