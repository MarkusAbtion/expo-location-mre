module.exports = {
  name: 'expo-location-mre',
  slug: 'expo-location-mre',
  version: '1.0.0',
  platforms: ['android'],
  android: {
    package: 'com.locationmre',
    permissions: [
      'ACCESS_COARSE_LOCATION',
      'ACCESS_FINE_LOCATION',
      'ACCESS_BACKGROUND_LOCATION',
      'FOREGROUND_SERVICE',
      'FOREGROUND_SERVICE_LOCATION',
    ],
  },
  plugins: [
    [
      'expo-location',
      {
        locationAlwaysAndWhenInUsePermission:
          'Allow $(PRODUCT_NAME) to use your location for background tracking.',
      },
    ],
  ],
}
