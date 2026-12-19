import React, {useState} from 'react';
import {
  ConfirmationResult,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
} from '@react-native-firebase/auth';
import {GoogleSignin} from '@react-native-google-signin/google-signin';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import {Defs, LinearGradient, Path, Stop, Svg} from 'react-native-svg';
import {auth, upsertUserProfile} from '../../firebase';
import {EmailIcon, EyeIcon, GoogleIcon, AppleIcon, KeyIcon, LockIcon, PersonAddIcon} from '../components/AuthIcons';
import {StaticEmblem, Wordmark} from '../components/LumiasBrand';
import styles from '../styles';
import {authErrorMessage} from '../services/auth';

const GOOGLE_WEB_CLIENT_ID =
  '460294279998-hnjft8h8777lta0c4ncbjiks4q9s3g8e.apps.googleusercontent.com';

GoogleSignin.configure({webClientId: GOOGLE_WEB_CLIENT_ID});

function LoginScreen({onRegister}: {onRegister: () => void}) {
  const {height, width} = useWindowDimensions();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [message, setMessage] = useState('');
  const [phoneConfirmation, setPhoneConfirmation] =
    useState<ConfirmationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const uiScale = Math.max(0.78, Math.min(Math.min(width / 360, height / 780), 1.15));

  const signIn = async () => {
    if (!email.trim() || !password.trim()) {
      setMessage('Vui lòng nhập đủ thông tin.');
      return;
    }

    setBusy(true);
    try {
      if (phoneConfirmation) {
        const credential = await phoneConfirmation.confirm(password.trim());
        await upsertUserProfile(credential.user, {
          provider: 'phone',
          phone: credential.user.phoneNumber || email.trim(),
        });
        setMessage('');
        return;
      }

      const phoneNumber = email.trim().replace(/[\s()-]/g, '');
      if (/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
        setPassword('');
        const confirmation = await signInWithPhoneNumber(auth, phoneNumber);
        setPhoneConfirmation(confirmation);
        setMessage('Mã OTP đã được gửi đến số điện thoại.');
        return;
      }

      const credential = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password,
      );
      await upsertUserProfile(credential.user, {provider: 'password'});
      setMessage('');
    } catch (error) {
      setMessage(authErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const signInWithGoogle = async () => {
    setBusy(true);
    try {
      await GoogleSignin.hasPlayServices({showPlayServicesUpdateDialog: true});
      const response = await GoogleSignin.signIn();
      if (response.type !== 'success' || !response.data.idToken) {
        setMessage('Không lấy được thông tin Google.');
        return;
      }
      const credential = await signInWithCredential(
        auth,
        GoogleAuthProvider.credential(response.data.idToken),
      );
      await upsertUserProfile(credential.user, {provider: 'google.com'});
      setMessage('');
    } catch (error) {
      setMessage(authErrorMessage(error));
    } finally {
      setBusy(false);
    }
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
              keyboardType={phoneConfirmation ? 'number-pad' : 'default'}
              placeholder={phoneConfirmation ? 'Mã OTP' : 'Mật khẩu'}
              placeholderTextColor="#626a72"
              secureTextEntry={!phoneConfirmation && !showPassword}
              style={styles.input}
              value={password}
            />
              {!phoneConfirmation && <Pressable
              accessibilityLabel={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              hitSlop={12}
              onPress={() => setShowPassword(value => !value)}
              style={styles.eyeButton}>
              <EyeIcon hidden={!showPassword} />
            </Pressable>}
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

        <Pressable disabled={busy} onPress={signIn} style={styles.loginButton}>
          <Text style={styles.loginButtonText}>{phoneConfirmation ? 'Xác nhận OTP' : 'Đăng nhập'}</Text>
        </Pressable>

        <View style={styles.orRow}>
          <View style={styles.orLine} />
          <Text style={styles.orText}>Hoặc đăng nhập với</Text>
          <View style={styles.orLine} />
        </View>

        <View style={styles.socialRow}>
          <Pressable disabled={busy} onPress={signInWithGoogle} style={styles.socialButton}>
            <GoogleIcon />
            <Text style={styles.socialText}>Google</Text>
          </Pressable>
          <Pressable onPress={() => setMessage('Apple chưa được bật trong Firebase.')} style={styles.socialButton}>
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

export default LoginScreen;
