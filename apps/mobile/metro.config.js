// Expo SDK 52+ 는 npm workspaces 모노레포를 자동 인식한다 (@jeollo/shared 등 TS 소스 직접 사용)
const { getDefaultConfig } = require('expo/metro-config');
module.exports = getDefaultConfig(__dirname);
