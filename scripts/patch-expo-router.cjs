const fs = require('node:fs');
const path = require('node:path');

const routerPackage = require('../node_modules/expo-router/package.json');
if (routerPackage.version !== '57.0.32') {
  process.exit(0);
}

const linkingFile = path.join(__dirname, '..', 'node_modules', 'expo-router', 'build', 'fork', 'useLinking.native.js');
if (!fs.existsSync(linkingFile)) {
  process.exit(0);
}

const source = fs.readFileSync(linkingFile, 'utf8');
const hookMarker = '    const independent = (0, native_1.useNavigationIndependentTree)();\n';
const hookPatch = `${hookMarker}    const mountedRef = (0, react_1.useRef)(false);\n    (0, react_1.useEffect)(() => {\n        mountedRef.current = true;\n        return () => {\n            mountedRef.current = false;\n        };\n    }, []);\n`;
const linkingCall = '                            onUnhandledLinking((0, extractPathFromURL_1.extractExpoPathFromURL)(prefixes, url));';
const guardedLinkingCall = '                            if (mountedRef.current) {\n                                onUnhandledLinking((0, extractPathFromURL_1.extractExpoPathFromURL)(prefixes, url));\n                            }';

if (source.includes('const mountedRef = (0, react_1.useRef)(false);')) {
  process.exit(0);
}
if (!source.includes(hookMarker) || !source.includes(linkingCall)) {
  console.warn('Budgy: expo-router patch target changed; skipping lifecycle patch.');
  process.exit(0);
}

const patched = source
  .replace(hookMarker, hookPatch)
  .replace(linkingCall, guardedLinkingCall);
fs.writeFileSync(linkingFile, patched);
