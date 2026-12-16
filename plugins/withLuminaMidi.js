const fs = require('fs');
const path = require('path');
const {
  createRunOncePlugin,
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
} = require('@expo/config-plugins');

function withLuminaMidi(config) {
  config = withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest;
    const permissions = manifest['uses-permission'] || [];
    const ensurePermission = (name, attributes = {}) => {
      const existing = permissions.find((entry) => entry.$['android:name'] === name);
      if (existing) {
        Object.assign(existing.$, attributes);
      } else {
        permissions.push({ $: { 'android:name': name, ...attributes } });
      }
    };

    ensurePermission('android.permission.BLUETOOTH', { 'android:maxSdkVersion': '30' });
    ensurePermission('android.permission.BLUETOOTH_ADMIN', { 'android:maxSdkVersion': '30' });
    ensurePermission('android.permission.BLUETOOTH_SCAN', {
      'android:usesPermissionFlags': 'neverForLocation',
    });
    ensurePermission('android.permission.BLUETOOTH_CONNECT');
    ensurePermission('android.permission.ACCESS_FINE_LOCATION', { 'android:maxSdkVersion': '30' });
    manifest['uses-permission'] = permissions;

    const features = manifest['uses-feature'] || [];
    const ensureFeature = (name) => {
      if (!features.some((entry) => entry.$['android:name'] === name)) {
        features.push({
          $: { 'android:name': name, 'android:required': 'false' },
        });
      }
    };
    ensureFeature('android.software.midi');
    ensureFeature('android.hardware.bluetooth_le');
    manifest['uses-feature'] = features;
    return modConfig;
  });

  config = withMainApplication(config, (modConfig) => {
    const marker = /PackageList\(this\)\.packages\.apply\s*\{/;
    if (!modConfig.modResults.contents.includes('add(LuminaMidiPackage())')) {
      if (!marker.test(modConfig.modResults.contents)) {
        throw new Error('Could not register LuminaMidiPackage in MainApplication.');
      }
      modConfig.modResults.contents = modConfig.modResults.contents.replace(
        marker,
        (match) => `${match}\n          add(LuminaMidiPackage())`
      );
    }
    return modConfig;
  });

  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const sourceDirectory = path.join(
        modConfig.modRequest.projectRoot,
        'modules',
        'lumina-midi',
        'android',
        'src',
        'main',
        'java',
        'com',
        'pablito331',
        'luminapads'
      );
      const targetDirectory = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        'com',
        'pablito331',
        'luminapads'
      );
      fs.mkdirSync(targetDirectory, { recursive: true });
      for (const file of ['LuminaMidiModule.java', 'LuminaMidiPackage.java']) {
        fs.copyFileSync(path.join(sourceDirectory, file), path.join(targetDirectory, file));
      }
      return modConfig;
    },
  ]);
}

module.exports = createRunOncePlugin(withLuminaMidi, 'with-lumina-midi', '1.0.0');
