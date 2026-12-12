import React, {useEffect, useRef, useState} from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {get, ref, set} from 'firebase/database';
import {auth, database} from './firebase';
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

const ORANGE = '#ff8200';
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

type UserProfile = {name: string; email: string; phone: string};

function authErrorMessage(error: unknown) {
  const code = (error as {code?: string})?.code;
  if (code === 'auth/email-already-in-use') return 'Email này đã được đăng ký.';
  if (code === 'auth/invalid-email') return 'Email không hợp lệ.';
  if (code === 'auth/weak-password') return 'Mật khẩu cần có ít nhất 6 ký tự.';
  if (code === 'auth/invalid-credential' || code === 'auth/user-not-found' || code === 'auth/wrong-password') return 'Email hoặc mật khẩu không đúng.';
  if (code === 'auth/network-request-failed') return 'Không thể kết nối mạng. Thử lại nhé.';
  if (code === 'PROFILE_NOT_FOUND') return 'Tài khoản đã tạo nhưng chưa có hồ sơ trên Realtime Database. Chưa thể đăng nhập.';
  if (code === 'database/permission-denied' || code === 'PERMISSION_DENIED') return 'Firebase từ chối truy cập hồ sơ. Hãy kiểm tra Realtime Database Rules.';
  return 'Có lỗi xảy ra. Vui lòng thử lại.';
}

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

function EmailIcon() {
  return (
    <Svg width="28" height="28" viewBox="0 0 28 28">
      <Path
        d="M4 6.5h20v15H4z M4 8l10 7 10-7"
        fill="none"
        stroke="#626a72"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function LockIcon() {
  return (
    <Svg width="28" height="28" viewBox="0 0 28 28">
      <Path
        d="M8 12V9a6 6 0 0112 0v3 M6 12h16v12H6z M14 17v3"
        fill="none"
        stroke="#626a72"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function EyeIcon({hidden}: {hidden: boolean}) {
  return (
    <Svg width="28" height="28" viewBox="0 0 28 28">
      <Path
        d="M3.5 14s3.8-6 10.5-6 10.5 6 10.5 6-3.8 6-10.5 6S3.5 14 3.5 14z"
        fill="none"
        stroke="#626a72"
        strokeWidth="1.8"
      />
      <Path
        d="M14 11a3 3 0 100 6 3 3 0 000-6z"
        fill="none"
        stroke="#626a72"
        strokeWidth="1.8"
      />
      {hidden && (
        <Path d="M5 5l18 18" stroke="#626a72" strokeWidth="1.8" />
      )}
    </Svg>
  );
}

function KeyIcon() {
  return (
    <Svg width="26" height="26" viewBox="0 0 28 28">
      <Path
        d="M17.5 5a5.5 5.5 0 11-3.8 9.5L5 23.2V19h3v-3h3l2.7-2.7A5.5 5.5 0 0117.5 5z M17.5 8.5h.01"
        fill="none"
        stroke="#f26b18"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function BackIcon() {
  return (
    <Svg width="24" height="24" viewBox="0 0 24 24">
      <Path
        d="M15 5l-7 7 7 7"
        fill="none"
        stroke="#24282c"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function UserIcon() {
  return (
    <Svg width="22" height="22" viewBox="0 0 24 24">
      <Path
        d="M12 12a4 4 0 100-8 4 4 0 000 8z M4 21c.8-4 3.4-6 8-6s7.2 2 8 6"
        fill="none"
        stroke="#626a72"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </Svg>
  );
}

function PhoneIcon() {
  return (
    <Svg width="22" height="22" viewBox="0 0 24 24">
      <Path
        d="M7 4l3 1-1 3c1 2 2 3 4 4l3-1 1 3c-1 2-2 3-4 3-4-1-7-4-8-8 0-2 1-4 2-5z"
        fill="none"
        stroke="#626a72"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function PersonAddIcon() {
  return (
    <Svg width="36" height="36" viewBox="0 0 46 46">
      <Path
        d="M17 22a7 7 0 100-14 7 7 0 000 14z M4 38c1-7 6-10 13-10s12 3 13 10 M35 21v12 M29 27h12"
        fill="none"
        stroke="#f26b18"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function StaticEmblem({size = 58}: {size?: number}) {
  return (
    <Svg width={size} height={size} viewBox="-55 -55 110 110">
      <Defs>
        <LinearGradient id="loginOrange" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#ffac19" />
          <Stop offset="1" stopColor="#ff7600" />
        </LinearGradient>
      </Defs>
      {Array.from({length: 8}).map((_, index) => (
        <G key={index} rotation={index * 45}>
          <Path d={PIECE_PATH} fill="url(#loginOrange)" />
        </G>
      ))}
    </Svg>
  );
}

function GoogleIcon() {
  return (
    <Svg width="30" height="30" viewBox="0 0 24 24">
      <Path fill="#4285F4" d="M21.35 12.27c0-.68-.06-1.36-.17-2H12v3.79h5.24a4.48 4.48 0 01-1.94 2.94v2.45h3.14c1.84-1.69 2.91-4.18 2.91-7.18z" />
      <Path fill="#34A853" d="M12 21.5c2.43 0 4.47-.8 5.96-2.16l-3.14-2.45c-.87.58-1.97.92-2.82.92-2.16 0-3.99-1.46-4.65-3.42H4.1v2.53A9 9 0 0012 21.5z" />
      <Path fill="#FBBC05" d="M7.35 14.39a5.4 5.4 0 010-3.39V8.47H4.1a9 9 0 000 8.45l3.25-2.53z" />
      <Path fill="#EA4335" d="M12 7.58c1.32 0 2.5.45 3.43 1.34L18 6.35C16.46 4.91 14.42 4 12 4a9 9 0 00-7.9 4.47l3.25 2.53C8.01 9.04 9.84 7.58 12 7.58z" />
    </Svg>
  );
}

function AppleIcon() {
  return (
    <Svg width="30" height="30" viewBox="0 0 24 24">
      <Path
        fill="#111315"
        d="M16.7 13.2c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-3 .9-3.8.9-.8 0-2-.9-3.3-.9-1.7 0-3.2 1-4.1 2.5-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.3 2.5 1.3-.1 1.8-.8 3.3-.8 1.5 0 1.9.8 3.3.8 1.4 0 2.3-1.2 3.2-2.4 1-1.4 1.4-2.8 1.4-2.9-.1 0-3.2-1.2-3.2-4.3zm-2.3-7.1c.7-.9 1.1-2.1 1-3.3-1 .1-2.3.7-3 1.6-.7.8-1.2 2-1 3.2 1.1.1 2.3-.6 3-1.5z"
      />
    </Svg>
  );
}

function Wordmark({width = 184}: {width?: number}) {
  return (
    <Svg width={width} height={Math.round(width * 0.129)} viewBox="0 0 256 33">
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
  );
}

function LoginScreen({onRegister}: {onRegister: () => void}) {
  const {height, width} = useWindowDimensions();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [message, setMessage] = useState('');
  const uiScale = Math.max(0.78, Math.min(Math.min(width / 360, height / 780), 1.15));

  const submit = () => {
    if (!email.trim() || !password) {
      setMessage('Vui lòng nhập đủ thông tin.');
      return;
    }
    setMessage('Thông tin đăng nhập đã sẵn sàng.');
  };

  return (
    <KeyboardAvoidingView
      style={styles.loginRoot}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.loginViewport}>
        <View style={[styles.loginCanvas, {transform: [{scale: uiScale}]}]}>
      <Svg style={styles.loginDecorationTop} viewBox="0 0 280 340">
        <Defs>
          <LinearGradient id="loginDecor" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#ffdfc1" stopOpacity="0.65" />
            <Stop offset="1" stopColor="#ff8a1e" stopOpacity="0.95" />
          </LinearGradient>
        </Defs>
        <Path fill="url(#loginDecor)" opacity="0.7" d="M162 0h118v150c-42-4-76-20-118-43-39-22-63-44-89-55 22-27 53-43 89-52z" />
        <Path fill="url(#loginDecor)" opacity="0.55" d="M280 167v110c-48-25-92-48-154-72-48-19-83-44-101-68 34-19 74-22 115-9 43 14 84 30 140 39z" />
      </Svg>

      <Svg style={styles.loginDecorationBottom} viewBox="0 0 400 170">
        <Defs>
          <LinearGradient id="loginWave" x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor="#ffd3ad" />
            <Stop offset="1" stopColor="#ff790c" />
          </LinearGradient>
        </Defs>
        <Path fill="#ffe8d5" d="M0 56c76-17 106 30 167 57 64 29 135 8 233-28v85H0z" />
        <Path fill="url(#loginWave)" d="M0 128c97 11 138-22 217-43 67-18 117-10 183 2v83H0z" />
      </Svg>

      <ScrollView
        contentContainerStyle={styles.loginCanvasContent}
        style={styles.canvasScroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.logoRow}>
          <StaticEmblem size={53} />
          <Wordmark width={165} />
        </View>

        <Text style={styles.welcomeTitle}>
          Chào mừng đến với hệ sinh thái Lumias
        </Text>

        <View style={styles.formFields}>
          <View style={styles.field}>
            <View style={styles.fieldIcon}>
              <EmailIcon />
            </View>
            <TextInput
              autoCapitalize="none"
              keyboardType="email-address"
              onChangeText={setEmail}
              placeholder="Email hoặc số điện thoại"
              placeholderTextColor="#626a72"
              style={styles.input}
              value={email}
            />
          </View>

          <View style={styles.field}>
            <View style={styles.fieldIcon}>
              <LockIcon />
            </View>
            <TextInput
              onChangeText={setPassword}
              placeholder="Mật khẩu"
              placeholderTextColor="#626a72"
              secureTextEntry={!showPassword}
              style={styles.input}
              value={password}
            />
            <Pressable
              accessibilityLabel={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              hitSlop={12}
              onPress={() => setShowPassword(value => !value)}
              style={styles.eyeButton}>
              <EyeIcon hidden={!showPassword} />
            </Pressable>
          </View>
        </View>

        <View style={styles.optionsRow}>
          <Pressable
            onPress={() => setRemember(value => !value)}
            style={styles.rememberButton}>
            <View style={[styles.checkbox, remember && styles.checkboxChecked]}>
              {remember && <Text style={styles.checkmark}>✓</Text>}
            </View>
            <Text
              ellipsizeMode="tail"
              numberOfLines={1}
              style={styles.rememberText}>
              Ghi nhớ đăng nhập
            </Text>
          </Pressable>
          <View style={styles.optionDivider} />
          <Pressable onPress={() => setMessage('Tính năng đang được hoàn thiện.')} style={styles.forgotButton}>
            <KeyIcon />
            <Text style={styles.forgotText}>Quên mật khẩu?</Text>
          </Pressable>
        </View>

        <View style={styles.formMessageSlot}>
          <Text
            ellipsizeMode="tail"
            numberOfLines={1}
            style={styles.formMessage}>
            {message}
          </Text>
        </View>

        <Pressable onPress={async () => {
          submit();
          if (email.trim() && password) {
            try {
              const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
              const profile = await get(ref(database, `users/${credential.user.uid}`));
              if (!profile.exists()) {
                await signOut(auth);
                setMessage(authErrorMessage({code: 'PROFILE_NOT_FOUND'}));
                return;
              }
              setMessage('');
            }
            catch (error) { setMessage(authErrorMessage(error)); }
          }
        }} style={styles.loginButton}>
          <Text style={styles.loginButtonText}>Đăng nhập</Text>
        </Pressable>

        <View style={styles.orRow}>
          <View style={styles.orLine} />
          <Text style={styles.orText}>Hoặc đăng nhập với</Text>
          <View style={styles.orLine} />
        </View>

        <View style={styles.socialRow}>
          <Pressable style={styles.socialButton}>
            <GoogleIcon />
            <Text style={styles.socialText}>Google</Text>
          </Pressable>
          <Pressable style={styles.socialButton}>
            <AppleIcon />
            <Text style={styles.socialText}>Apple</Text>
          </Pressable>
        </View>

        <Pressable onPress={onRegister} style={styles.signupCard}>
          <View style={styles.signupIconBox}>
            <PersonAddIcon />
          </View>
          <View style={styles.signupCopy}>
            <Text style={styles.signupQuestion}>Bạn chưa có tài khoản?</Text>
            <Text style={styles.signupAction}>Đăng ký ngay  →</Text>
          </View>
        </Pressable>
      </ScrollView>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

type RegisterField = 'name' | 'email' | 'phone' | 'password' | 'confirm';
type TextInputRef = React.ElementRef<typeof TextInput>;
type ScrollViewRef = React.ElementRef<typeof ScrollView>;

function RegisterScreen({onBack, onRegistrationStart, onRegistrationSuccess, onRegistrationFailure}: {
  onBack: () => void;
  onRegistrationStart: () => void;
  onRegistrationSuccess: () => void;
  onRegistrationFailure: () => void;
}) {
  const {height, width} = useWindowDimensions();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirm: '',
  });
  const [errors, setErrors] = useState<Partial<Record<RegisterField, string>>>({});
  const nameRef = useRef<TextInputRef>(null);
  const emailRef = useRef<TextInputRef>(null);
  const phoneRef = useRef<TextInputRef>(null);
  const passwordRef = useRef<TextInputRef>(null);
  const confirmRef = useRef<TextInputRef>(null);
  const registerScrollRef = useRef<ScrollViewRef>(null);
  const uiScale = Math.max(0.78, Math.min(Math.min(width / 360, height / 780), 1.15));

  const setField = (field: RegisterField, value: string) => {
    setForm(current => ({...current, [field]: value}));
    setErrors(current => ({...current, [field]: undefined}));
  };

  const fieldMessages: Record<RegisterField, string> = {
    name: 'Vui lòng nhập họ và tên.',
    email: 'Vui lòng nhập email.',
    phone: 'Vui lòng nhập số điện thoại.',
    password: 'Vui lòng nhập mật khẩu.',
    confirm: 'Vui lòng xác nhận mật khẩu.',
  };

  const scrollToField = (offset: number) => {
    setTimeout(() => {
      registerScrollRef.current?.scrollTo({y: offset, animated: true});
    }, 80);
  };

  const focusNext = (field: RegisterField, nextRef: React.RefObject<TextInputRef | null>) => {
    if (!form[field].trim()) {
      setErrors(current => ({...current, [field]: fieldMessages[field]}));
      return;
    }
    nextRef.current?.focus();
  };

  const validateForm = () => {
    const nextErrors: Partial<Record<RegisterField, string>> = {};
    const fields: RegisterField[] = ['name', 'email', 'phone', 'password', 'confirm'];
    fields.forEach(field => {
      if (!form[field].trim()) {
        nextErrors[field] = fieldMessages[field];
      }
    });
    if (form.password && form.confirm && form.password !== form.confirm) {
      nextErrors.confirm = 'Mật khẩu xác nhận chưa khớp.';
    }
    setErrors(nextErrors);
    const firstError = fields.find(field => nextErrors[field]);
    const refs: Record<RegisterField, React.RefObject<TextInputRef | null>> = {
      name: nameRef,
      email: emailRef,
      phone: phoneRef,
      password: passwordRef,
      confirm: confirmRef,
    };
    if (firstError) {
      refs[firstError].current?.focus();
      return false;
    }
    return true;
  };

  return (
    <KeyboardAvoidingView
      style={styles.loginRoot}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={0}>
      <View style={styles.loginViewport}>
        <View style={[styles.loginCanvas, {transform: [{scale: uiScale}]}]}>
          <Svg style={styles.registerDecorationTop} viewBox="0 0 280 340">
            <Defs>
              <LinearGradient id="registerDecor" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#ffdfc1" stopOpacity="0.65" />
                <Stop offset="1" stopColor="#ff8a1e" stopOpacity="0.95" />
              </LinearGradient>
            </Defs>
            <Path fill="url(#registerDecor)" opacity="0.7" d="M162 0h118v150c-42-4-76-20-118-43-39-22-63-44-89-55 22-27 53-43 89-52z" />
          </Svg>

          <Svg style={styles.loginDecorationBottom} viewBox="0 0 400 170">
            <Defs>
              <LinearGradient id="registerWave" x1="0" y1="1" x2="1" y2="0">
                <Stop offset="0" stopColor="#ffd3ad" />
                <Stop offset="1" stopColor="#ff790c" />
              </LinearGradient>
            </Defs>
            <Path fill="#ffe8d5" d="M0 56c76-17 106 30 167 57 64 29 135 8 233-28v85H0z" />
            <Path fill="url(#registerWave)" d="M0 128c97 11 138-22 217-43 67-18 117-10 183 2v83H0z" />
          </Svg>

          <ScrollView
            ref={registerScrollRef}
            contentContainerStyle={styles.loginCanvasContent}
            style={styles.canvasScroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <Pressable accessibilityLabel="Quay lại đăng nhập" onPress={onBack} style={styles.registerBack}>
              <BackIcon />
            </Pressable>

            <View style={styles.registerBrand}>
              <StaticEmblem size={28} />
              <Wordmark width={104} />
            </View>

            <Text style={styles.registerTitle}>Đăng ký tài khoản</Text>
            <Text style={styles.registerSubtitle}>
              Tạo tài khoản Lumias để quản lý và{ '\n' }điều khiển thiết bị dễ dàng hơn
            </Text>

            <View style={styles.registerFields}>
              <View style={styles.registerFieldSlot}>
                <View style={[styles.registerField, errors.name && styles.registerFieldError]}>
                <View style={styles.registerFieldIcon}><UserIcon /></View>
                <TextInput
                  ref={nameRef}
                  placeholder="Họ và tên"
                  placeholderTextColor="#626a72"
                  returnKeyType="next"
                  submitBehavior="submit"
                  onChangeText={value => setField('name', value)}
                  onFocus={() => scrollToField(0)}
                  onSubmitEditing={() => focusNext('name', emailRef)}
                  style={styles.registerInput}
                  value={form.name}
                />
                </View>
                {errors.name && <Text style={styles.registerError}>{errors.name}</Text>}
              </View>
              <View style={styles.registerFieldSlot}>
                <View style={[styles.registerField, errors.email && styles.registerFieldError]}>
                <View style={styles.registerFieldIcon}><EmailIcon /></View>
                <TextInput
                  ref={emailRef}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="Email"
                  placeholderTextColor="#626a72"
                  returnKeyType="next"
                  submitBehavior="submit"
                  onChangeText={value => setField('email', value)}
                  onFocus={() => scrollToField(38)}
                  onSubmitEditing={() => focusNext('email', phoneRef)}
                  style={styles.registerInput}
                  value={form.email}
                />
                </View>
                {errors.email && <Text style={styles.registerError}>{errors.email}</Text>}
              </View>
              <View style={styles.registerFieldSlot}>
                <View style={[styles.registerField, errors.phone && styles.registerFieldError]}>
                <View style={styles.registerFieldIcon}><PhoneIcon /></View>
                <TextInput
                  ref={phoneRef}
                  keyboardType="phone-pad"
                  placeholder="Số điện thoại"
                  placeholderTextColor="#626a72"
                  returnKeyType="next"
                  submitBehavior="submit"
                  onChangeText={value => setField('phone', value)}
                  onFocus={() => scrollToField(100)}
                  onSubmitEditing={() => focusNext('phone', passwordRef)}
                  style={styles.registerInput}
                  value={form.phone}
                />
                </View>
                {errors.phone && <Text style={styles.registerError}>{errors.phone}</Text>}
              </View>
              <View style={styles.registerFieldSlot}>
                <View style={[styles.registerField, errors.password && styles.registerFieldError]}>
                <View style={styles.registerFieldIcon}><LockIcon /></View>
                <TextInput
                  ref={passwordRef}
                  placeholder="Mật khẩu"
                  placeholderTextColor="#626a72"
                  returnKeyType="next"
                  submitBehavior="submit"
                  onChangeText={value => setField('password', value)}
                  onFocus={() => scrollToField(175)}
                  onSubmitEditing={() => focusNext('password', confirmRef)}
                  secureTextEntry={!showPassword}
                  style={styles.registerInput}
                  value={form.password}
                />
                <Pressable onPress={() => setShowPassword(value => !value)} style={styles.registerEyeButton}>
                  <EyeIcon hidden={!showPassword} />
                </Pressable>
                </View>
                {errors.password && <Text style={styles.registerError}>{errors.password}</Text>}
              </View>
              <View style={styles.registerFieldSlot}>
                <View style={[styles.registerField, errors.confirm && styles.registerFieldError]}>
                <View style={styles.registerFieldIcon}><LockIcon /></View>
                <TextInput
                  ref={confirmRef}
                  placeholder="Xác nhận mật khẩu"
                  placeholderTextColor="#626a72"
                  returnKeyType="done"
                  onChangeText={value => setField('confirm', value)}
                  onFocus={() => scrollToField(230)}
                  onSubmitEditing={validateForm}
                  secureTextEntry={!showConfirm}
                  style={styles.registerInput}
                  value={form.confirm}
                />
                <Pressable onPress={() => setShowConfirm(value => !value)} style={styles.registerEyeButton}>
                  <EyeIcon hidden={!showConfirm} />
                </Pressable>
                </View>
                {errors.confirm && <Text style={styles.registerError}>{errors.confirm}</Text>}
              </View>
            </View>

            <View style={styles.registerRequirements}>
              <Text style={styles.registerRequirement}>✓  Từ 8 ký tự trở lên</Text>
              <Text style={styles.registerRequirement}>✓  Có chữ và số</Text>
              <Text style={styles.registerRequirement}>✓  Có ít nhất 1 ký tự đặc biệt (ví dụ: @ # !)</Text>
            </View>

            <Pressable onPress={async () => {
              if (!validateForm()) return;
              onRegistrationStart();
              try {
                const credential = await createUserWithEmailAndPassword(auth, form.email.trim(), form.password);
                await updateProfile(credential.user, {displayName: form.name.trim()});
                const profileRef = ref(database, `users/${credential.user.uid}`);
                await set(profileRef, {
                  name: form.name.trim(),
                  email: form.email.trim(),
                  phone: form.phone.trim(),
                  createdAt: new Date().toISOString(),
                });
                const savedProfile = await get(profileRef);
                if (!savedProfile.exists()) throw {code: 'PROFILE_NOT_FOUND'};
                onRegistrationSuccess();
              } catch (error) {
                onRegistrationFailure();
                setErrors(current => ({...current, email: authErrorMessage(error)}));
              }
            }} style={styles.registerButton}>
              <Text style={styles.registerButtonText}>Đăng ký</Text>
            </Pressable>

            <View style={styles.registerLoginPrompt}>
              <Text style={styles.registerPromptText}>
                Đã có tài khoản?{' '}
                <Text onPress={onBack} style={styles.registerPromptLink}>Đăng nhập</Text>
              </Text>
            </View>
          </ScrollView>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function SignedInScreen({user}: {user: import('firebase/auth').User}) {
  return (
    <View style={{flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, backgroundColor: '#fbf8f6'}}>
      <StaticEmblem />
      <Text style={{fontSize: 22, fontWeight: '800', color: '#111315', marginTop: 18}}>Đăng nhập thành công</Text>
      <Text style={{fontSize: 15, color: '#59616a', marginTop: 10}}>{user.displayName || user.email}</Text>
      <Pressable onPress={() => signOut(auth)} style={[styles.loginButton, {position: 'relative', left: 0, right: 0, top: 0, width: '100%', marginTop: 30}]}>
        <Text style={styles.loginButtonText}>Đăng xuất</Text>
      </Pressable>
    </View>
  );
}

function RegistrationSuccessScreen({onContinue}: {onContinue: () => void}) {
  return (
    <View style={{flex: 1, backgroundColor: '#fff9f4', overflow: 'hidden', justifyContent: 'center', paddingHorizontal: 34}}>
      <Svg style={{position: 'absolute', top: 0, right: 0, width: '100%', height: 250}} viewBox="0 0 400 250">
        <Defs>
          <LinearGradient id="successGlow" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#ffb24b" stopOpacity="0.12" />
            <Stop offset="1" stopColor="#ff7a00" stopOpacity="0.68" />
          </LinearGradient>
        </Defs>
        <Path d="M180 250C240 120 300 50 400 48V0H150C170 75 150 170 0 250Z" fill="url(#successGlow)" />
      </Svg>
      <Svg style={{position: 'absolute', bottom: 0, left: 0, width: '100%', height: 240}} viewBox="0 0 400 240">
        <Defs>
          <LinearGradient id="successWave" x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor="#ffe4cf" />
            <Stop offset="1" stopColor="#ff790c" />
          </LinearGradient>
        </Defs>
        <Path d="M0 100C120 120 210 220 400 110V240H0Z" fill="#ffead9" />
        <Path d="M0 190C140 210 260 110 400 80V240H0Z" fill="url(#successWave)" />
      </Svg>
      <View style={{alignItems: 'center'}}>
        <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 78}}>
          <StaticEmblem size={54} />
          <Wordmark width={190} />
        </View>
        <View style={{width: 180, height: 180, borderRadius: 90, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff0df', borderWidth: 2, borderColor: '#ffd29f', shadowColor: '#ff9b24', shadowOpacity: 0.28, shadowRadius: 24, elevation: 8}}>
          <Svg width={108} height={108} viewBox="0 0 100 100">
            <Circle cx="50" cy="50" r="45" fill="#ff9414" />
            <Path d="M27 51l16 17 32-37" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </View>
        <Text style={{color: '#28180f', fontSize: 31, fontWeight: '800', textAlign: 'center', marginTop: 48}}>Đăng ký thành công</Text>
        <View style={{width: 76, height: 3, backgroundColor: '#ff9414', borderRadius: 2, marginTop: 22, marginBottom: 34}} />
        <Text style={{color: '#5e5752', fontSize: 18, lineHeight: 28, textAlign: 'center'}}>Tài khoản của bạn đã được tạo thành công. Hãy bắt đầu khám phá hệ sinh thái Lumias.</Text>
        <Pressable onPress={onContinue} style={{alignItems: 'center', justifyContent: 'center', width: '100%', height: 62, backgroundColor: '#ff7900', borderRadius: 32, marginTop: 46, elevation: 5}}>
          <Text style={{color: '#fff', fontSize: 22, fontWeight: '800'}}>Bắt đầu ngay</Text>
        </Pressable>
      </View>
    </View>
  );
}

function App() {
  const [isLoading, setIsLoading] = useState(true);
  const [screen, setScreen] = useState<'login' | 'register'>('login');
  const [currentUser, setCurrentUser] = useState<import('firebase/auth').User | null>(null);
  const [registrationStatus, setRegistrationStatus] = useState<'idle' | 'creating' | 'success'>('idle');

  useEffect(() => {
    const timer = setTimeout(() => setIsLoading(false), CYCLE_MS);
    const unsubscribe = onAuthStateChanged(auth, async user => {
      setCurrentUser(null);
      if (!user) return;
      try {
        const profile = await get(ref(database, `users/${user.uid}`));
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
        <SignedInScreen user={currentUser} />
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

const styles = StyleSheet.create({
  splash: {
    backgroundColor: '#fbf7f4',
    flex: 1,
    overflow: 'hidden',
  },
  cornerTop: {
    height: 190,
    position: 'absolute',
    right: 0,
    top: 0,
    width: 220,
  },
  cornerBottom: {
    bottom: 0,
    height: 210,
    left: 0,
    position: 'absolute',
    width: '100%',
  },
  brand: {
    alignItems: 'center',
    position: 'absolute',
    top: '27%',
    width: '100%',
  },
  emblemStage: {
    height: 190,
    position: 'relative',
    width: 190,
  },
  emblemLayer: {
    height: 190,
    left: 0,
    position: 'absolute',
    top: 0,
    width: 190,
  },
  wordmark: {
    marginTop: -24,
  },
  slogan: {
    color: '#51504e',
    fontSize: 15,
    lineHeight: 23,
    marginTop: 22,
    textAlign: 'center',
  },
  spinner: {
    alignSelf: 'center',
    borderColor: '#e8e2de',
    borderRadius: 15,
    borderRightColor: ORANGE,
    borderTopColor: ORANGE,
    borderWidth: 2.5,
    height: 30,
    position: 'absolute',
    top: '69%',
    width: 30,
  },
  loginRoot: {
    backgroundColor: '#fbf8f6',
    flex: 1,
  },
  loginViewport: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  loginCanvas: {
    backgroundColor: '#fbf8f6',
    height: 780,
    overflow: 'hidden',
    position: 'absolute',
    width: 360,
  },
  canvasScroll: {
    flex: 1,
  },
  registerDecorationTop: {
    height: 230,
    position: 'absolute',
    right: 0,
    top: 0,
    width: 190,
  },
  registerBack: {
    left: 18,
    padding: 6,
    position: 'absolute',
    top: 28,
    zIndex: 3,
  },
  registerBrand: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    left: 28,
    position: 'absolute',
    right: 28,
    top: 68,
  },
  registerTitle: {
    color: '#111315',
    fontSize: 25,
    fontWeight: '800',
    left: 28,
    lineHeight: 30,
    position: 'absolute',
    right: 28,
    top: 137,
  },
  registerSubtitle: {
    color: '#59616a',
    fontSize: 13,
    left: 28,
    lineHeight: 17,
    position: 'absolute',
    right: 28,
    top: 174,
  },
  registerFields: {
    gap: 0,
    left: 28,
    position: 'absolute',
    right: 28,
    top: 222,
  },
  registerFieldSlot: {
    height: 55,
  },
  registerField: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderColor: '#e8e5e2',
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    height: 38,
    paddingRight: 8,
  },
  registerFieldError: {
    borderColor: '#f26b18',
  },
  registerFieldIcon: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 38,
  },
  registerInput: {
    color: '#3f474f',
    flex: 1,
    fontSize: 12,
    paddingHorizontal: 7,
    paddingVertical: 0,
  },
  registerEyeButton: {
    padding: 2,
  },
  registerRequirements: {
    left: 28,
    position: 'absolute',
    right: 28,
    top: 503,
  },
  registerRequirement: {
    color: '#626a72',
    fontSize: 10,
    lineHeight: 15,
  },
  registerButton: {
    alignItems: 'center',
    backgroundColor: '#ff7610',
    borderRadius: 14,
    height: 44,
    justifyContent: 'center',
    left: 28,
    position: 'absolute',
    right: 28,
    top: 557,
  },
  registerButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '800',
  },
  registerLoginPrompt: {
    alignItems: 'center',
    left: 28,
    position: 'absolute',
    right: 28,
    top: 616,
  },
  registerPromptText: {
    color: '#30353a',
    fontSize: 14,
  },
  registerPromptLink: {
    color: '#f26b18',
    fontWeight: '700',
  },
  registerError: {
    color: '#f26b18',
    fontSize: 9,
    lineHeight: 13,
    marginLeft: 38,
    marginTop: 1,
  },
  loginDecorationTop: {
    height: 340,
    position: 'absolute',
    right: 0,
    top: 0,
    width: 280,
  },
  loginDecorationBottom: {
    bottom: 0,
    height: 150,
    left: 0,
    position: 'absolute',
    width: '100%',
  },
  loginCanvasContent: {
    height: 780,
    position: 'relative',
    width: 360,
  },
  logoRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    left: 28,
    position: 'absolute',
    right: 28,
    top: 104,
  },
  welcomeTitle: {
    color: '#111315',
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
    lineHeight: 29,
    left: 28,
    position: 'absolute',
    right: 28,
    top: 190,
  },
  welcomeSubtitle: {
    color: '#59616a',
    fontSize: 18,
    lineHeight: 23,
    left: 28,
    position: 'absolute',
    right: 28,
    top: 253,
  },
  formFields: {
    gap: 10,
    left: 28,
    position: 'absolute',
    right: 28,
    top: 280,
  },
  field: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderColor: '#e8e5e2',
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    height: 48,
    paddingRight: 12,
    shadowColor: '#8b8178',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 2,
  },
  fieldIcon: {
    alignItems: 'center',
    borderRightColor: '#d5d5d5',
    borderRightWidth: 1,
    height: 30,
    justifyContent: 'center',
    width: 58,
  },
  input: {
    color: '#3f474f',
    flex: 1,
    fontSize: 15,
    paddingHorizontal: 14,
  },
  eyeButton: {
    paddingLeft: 8,
  },
  optionsRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    left: 28,
    position: 'absolute',
    right: 28,
    top: 405,
  },
  rememberButton: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 1,
  },
  checkbox: {
    alignItems: 'center',
    borderColor: '#ff7812',
    borderRadius: 6,
    borderWidth: 2,
    height: 23,
    justifyContent: 'center',
    width: 23,
  },
  checkboxChecked: {
    backgroundColor: '#ff7812',
  },
  checkmark: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 21,
  },
  rememberText: {
    color: '#2f353b',
    flexShrink: 1,
    fontSize: 13,
    marginLeft: 9,
  },
  optionDivider: {
    backgroundColor: '#d7d7d7',
    height: 28,
    marginHorizontal: 8,
    width: 1,
  },
  forgotButton: {
    alignItems: 'center',
    backgroundColor: '#fff0e4',
    borderRadius: 25,
    flexDirection: 'row',
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  forgotText: {
    color: '#f26b18',
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 2,
  },
  formMessage: {
    color: '#f26b18',
    fontSize: 13,
  },
  formMessageSlot: {
    height: 20,
    justifyContent: 'center',
    left: 28,
    position: 'absolute',
    right: 28,
    top: 252,
  },
  loginButton: {
    alignItems: 'center',
    backgroundColor: '#ff7610',
    borderRadius: 20,
    height: 50,
    justifyContent: 'center',
    left: 28,
    position: 'absolute',
    right: 28,
    top: 456,
    shadowColor: '#ff7610',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.23,
    shadowRadius: 9,
    elevation: 4,
  },
  loginButtonText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '800',
  },
  orRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 14,
    left: 28,
    position: 'absolute',
    right: 28,
    top: 528,
  },
  orLine: {
    backgroundColor: '#dedbd8',
    flex: 1,
    height: 1,
  },
  orText: {
    color: '#626a72',
    fontSize: 16,
  },
  socialRow: {
    flexDirection: 'row',
    gap: 12,
    left: 28,
    position: 'absolute',
    right: 28,
    top: 554,
  },
  socialButton: {
    alignItems: 'center',
    backgroundColor: '#fff',
    borderColor: '#e9e6e3',
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    height: 50,
    justifyContent: 'center',
    shadowColor: '#8b8178',
    shadowOffset: {width: 0, height: 3},
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 1,
  },
  socialText: {
    color: '#111315',
    fontSize: 15,
    marginLeft: 10,
  },
  signupCard: {
    alignItems: 'center',
    backgroundColor: '#fff0e1',
    borderColor: '#fff',
    borderRadius: 17,
    borderWidth: 1,
    flexDirection: 'row',
    height: 60,
    left: 28,
    position: 'absolute',
    right: 28,
    top: 621,
    paddingHorizontal: 12,
    shadowColor: '#8b8178',
    shadowOffset: {width: 0, height: 3},
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  signupIconBox: {
    alignItems: 'center',
    backgroundColor: '#ffe0c2',
    borderRadius: 14,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  signupCopy: {
    borderLeftColor: '#f4c9a5',
    borderLeftWidth: 1,
    marginLeft: 10,
    paddingLeft: 10,
  },
  signupQuestion: {
    color: '#30353a',
    fontSize: 12,
  },
  signupAction: {
    color: '#f26b18',
    fontSize: 17,
    fontWeight: '800',
    marginTop: 2,
  },
});

export default App;
