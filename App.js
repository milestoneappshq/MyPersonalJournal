import React, {useContext, useEffect, useState} from 'react';
import {LogBox, StatusBar, StyleSheet, View} from 'react-native';
import {SafeAreaProvider, useSafeAreaInsets} from 'react-native-safe-area-context';
import AppNavigator from './src/navigation/AppNavigator';
import SplashScreen from './src/components/SplashScreen';
import PrivacyLockOverlay from './src/components/PrivacyLockOverlay';
import {enableScreens} from 'react-native-screens';
import {notificationService} from './src/utils/NotificationService';
import {ThemeProvider, ThemeContext} from './src/context/ThemeContext';
import {PrivacyLockProvider} from './src/context/PrivacyLockContext';
import {colors} from './src/utils/colors';

enableScreens();

// Inner component so it can consume ThemeContext for dynamic StatusBar
const AppContent = () => {
  const {isDarkMode} = useContext(ThemeContext);
  const currentColors = isDarkMode ? colors.dark : colors.light;
  const [isLoading, setIsLoading] = useState(true);
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, {backgroundColor: currentColors.background}]}>
      <StatusBar
        barStyle={isDarkMode ? 'light-content' : 'dark-content'}
      />
      {isLoading ? (
        <SplashScreen onFinish={() => setIsLoading(false)} />
      ) : (
        <>
          <View style={{flex: 1, paddingBottom: insets.bottom}}>
            <AppNavigator />
          </View>
          <PrivacyLockOverlay />
        </>
      )}
    </View>
  );
};

const App = () => {
  useEffect(() => {
    // Only ignore known non-fatal cosmetic logs in development
    LogBox.ignoreLogs(['VirtualizedLists should never be nested']);

    // Initialize notifications
    notificationService.initialize().catch(err => {
      console.error('Failed to initialize notifications:', err);
    });
  }, []);

  return (
    <ThemeProvider>
      <PrivacyLockProvider>
        <SafeAreaProvider>
          <AppContent />
        </SafeAreaProvider>
      </PrivacyLockProvider>
    </ThemeProvider>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5EFF9',
  },
});

export default App;
