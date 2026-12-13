// Keep Expo's evaluated identifier aligned with the native Android flavour.
module.exports = ({ config }) => {
  const variant = process.env.APP_VARIANT || 'production';
  if (variant !== 'staging' && variant !== 'production') throw new Error('Unknown APP_VARIANT');
  return {
    ...config,
    name: variant === 'staging' ? 'Euphoria Staging' : 'Euphoria',
    android: { ...config.android, package: variant === 'staging' ? 'com.euphoria.staging' : 'com.euphoria.app' },
    ios: { ...config.ios, bundleIdentifier: variant === 'staging' ? 'com.euphoria.staging' : 'com.euphoria.app' },
  };
};
