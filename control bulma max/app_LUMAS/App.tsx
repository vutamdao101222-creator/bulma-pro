import React, {useEffect, useRef, useState} from 'react';
import {
  Animated,
  Easing,
  StatusBar,
  Text,
  View,
} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {onAuthStateChanged, signOut, User} from '@react-native-firebase/auth';
import {auth, upsertUserProfile} from './firebase';
import HomeScreen from './src/screens/HomeScreen';
import LoginScreen from './src/screens/LoginScreen';
import RegisterScreen from './src/screens/RegisterScreen';
import RegistrationSuccessScreen from './src/screens/RegistrationSuccessScreen';
import styles from './src/styles';
import {
  Circle,
  Defs,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
  Svg,
} from 'react-native-svg';

const CYCLE_MS = 2800;
const PIECES = [
  [27.72, 11.48],
  [11.48, 27.72],
  [-11.48, 27.72],
  [-27.72, 11.48],
  [-27.72, -11.48],
  [-11.48, -27.72],
  [11.48, -27.72],
  [27.72, -11.48],
] as const;

const PIECE_PATH = 'M 8.45 3.5 L 47.87 3.5 A 48 48 0 0 1 36.33 31.38 Z';
const MOTION_INPUT = [0, 0.1, 0.33, 0.42, 0.63, 0.7, 0.77, 1];



function AnimatedSplash() {
  const progress = useRef(new Animated.Value(0)).current;
  const spinnerProgress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: CYCLE_MS,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    const spinner = Animated.loop(
      Animated.timing(spinnerProgress, {
        toValue: 1,
        duration: 950,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    animation.start();
    spinner.start();

    return () => {
      animation.stop();
      spinner.stop();
    };
  }, [progress, spinnerProgress]);

  const wheelScale = progress.interpolate({
    inputRange: [0, 0.1, 0.33, 0.42, 0.6, 0.65, 0.7, 0.77, 1],
    outputRange: [1, 1, 1.035, 1.035, 1, 0.96, 1.055, 1, 1],
  });
  const glowOpacity = progress.interpolate({
    inputRange: MOTION_INPUT,
    outputRange: [0, 0, 0.36, 0.36, 0.18, 0, 0, 0],
  });
  const spinnerRotation = spinnerProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <View style={styles.splash} accessibilityLabel="Lumias - màn hình khởi động">
      <Svg style={styles.cornerTop} viewBox="0 0 220 190">
        <Defs>
          <LinearGradient id="topColor" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#ffab61" />
            <Stop offset="1" stopColor="#ffdfbb" />
          </LinearGradient>
        </Defs>
        <Path fill="url(#topColor)" d="M0 0H220V190C110 172 33 103 0 0Z" />
      </Svg>

      <Svg style={styles.cornerBottom} viewBox="0 0 400 210">
        <Defs>
          <LinearGradient id="waveColor" x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor="#ff9c42" />
            <Stop offset="1" stopColor="#ffcf9c" />
          </LinearGradient>
          <LinearGradient id="waveSoft" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#ffd5b0" stopOpacity="0.76" />
            <Stop offset="1" stopColor="#ffe5ce" stopOpacity="0.3" />
          </LinearGradient>
        </Defs>
        <Path fill="url(#waveSoft)" d="M0 0C97 19 118 116 222 140C287 155 351 130 400 145V210H0Z" />
        <Path fill="url(#waveColor)" d="M0 77C109 76 168 146 245 210H0Z" />
      </Svg>

      <View style={styles.brand}>
        <View style={styles.emblemStage}>
          <Animated.View style={[styles.emblemLayer, {opacity: glowOpacity}]}>
            <Svg width="190" height="190" viewBox="-100 -100 200 200">
              <Defs>
                <RadialGradient id="halo" cx="0" cy="0" r="90">
                  <Stop offset="0" stopColor="#ff9a17" stopOpacity="0.64" />
                  <Stop offset="1" stopColor="#ff9a17" stopOpacity="0" />
                </RadialGradient>
              </Defs>
              <Circle cx="0" cy="0" r="90" fill="url(#halo)" />
            </Svg>
          </Animated.View>

          <Animated.View
            style={[styles.emblemLayer, {transform: [{scale: wheelScale}]}]}>
            {PIECES.map(([dx, dy], index) => {
              const translateX = progress.interpolate({
                inputRange: MOTION_INPUT,
                outputRange: [0, 0, dx, dx, 0, dx * 0.11, 0, 0],
              });
              const translateY = progress.interpolate({
                inputRange: MOTION_INPUT,
                outputRange: [0, 0, dy, dy, 0, dy * 0.11, 0, 0],
              });

              return (
                <Animated.View
                  key={index}
                  style={[
                    styles.emblemLayer,
                    {transform: [{translateX}, {translateY}]},
                  ]}>
                  <Svg width="190" height="190" viewBox="-100 -100 200 200">
                    <Defs>
                      <LinearGradient
                        id={`orange${index}`}
                        x1="0"
                        y1="0"
                        x2="1"
                        y2="1">
                        <Stop offset="0" stopColor="#ffac19" />
                        <Stop offset="1" stopColor="#ff7600" />
                      </LinearGradient>
                    </Defs>
                    <G rotation={index * 45}>
                      <Path
                        d={PIECE_PATH}
                        fill={`url(#orange${index})`}
                        strokeLinejoin="round"
                      />
                    </G>
                  </Svg>
                </Animated.View>
              );
            })}
          </Animated.View>
        </View>

        <Svg width="225" height="33" viewBox="0 0 256 33" style={styles.wordmark}>
          <G
            fill="none"
            stroke="#111111"
            strokeWidth="6.2"
            strokeLinecap="round"
            strokeLinejoin="round">
            <Path d="M5 5 V22 Q5 28 12 28 H41" />
            <Path d="M51 5 V18 Q51 28 62 28 H78 Q91 28 91 18 V5" />
            <Path d="M102 28 V7 Q102 3 105 6 L124 26 Q126 29 129 26 L148 6 Q151 3 151 7 V28" />
            <Path d="M163 5 V28" />
            <Path d="M175 28 L193 6 Q195 3 198 6 L215 28" />
            <Path d="M251 5 H228 Q221 5 221 11 Q221 17 228 17 H244 Q251 17 251 22 Q251 28 244 28 H222" />
          </G>
        </Svg>

        <Text style={styles.slogan}>
          Hệ sinh thái thiết bị thông minh{ '\n' }cho cuộc sống tiện nghi
        </Text>
      </View>

      <Animated.View
        style={[styles.spinner, {transform: [{rotate: spinnerRotation}]}]}
      />
    </View>
  );
}







function App() {
  const [isLoading, setIsLoading] = useState(true);
  const [screen, setScreen] = useState<'login' | 'register'>('login');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [registrationStatus, setRegistrationStatus] = useState<'idle' | 'creating' | 'success'>('idle');

  useEffect(() => {
    const timer = setTimeout(() => setIsLoading(false), CYCLE_MS);
    const unsubscribe = onAuthStateChanged(auth, async user => {
      setCurrentUser(null);
      if (!user) return;
      try {
        const profile = await upsertUserProfile(user);
        if (profile.exists()) setCurrentUser(user);
        else await signOut(auth);
      } catch {
        await signOut(auth);
      }
    });
    return () => { clearTimeout(timer); unsubscribe(); };
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      {isLoading ? (
        <AnimatedSplash />
      ) : registrationStatus === 'success' ? (
        <RegistrationSuccessScreen onContinue={() => setRegistrationStatus('idle')} />
      ) : currentUser && registrationStatus !== 'creating' ? (
        <HomeScreen user={currentUser} />
      ) : screen === 'login' ? (
        <LoginScreen onRegister={() => setScreen('register')} />
      ) : (
        <RegisterScreen
          onBack={() => setScreen('login')}
          onRegistrationStart={() => setRegistrationStatus('creating')}
          onRegistrationSuccess={() => setRegistrationStatus('success')}
          onRegistrationFailure={() => setRegistrationStatus('idle')}
        />
      )}
    </SafeAreaProvider>
  );
}


export default App;
