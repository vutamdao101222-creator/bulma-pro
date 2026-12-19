import React, {useRef, useState} from 'react';
import {
  createUserWithEmailAndPassword,
  updateProfile,
} from '@react-native-firebase/auth';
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
import {
  BackIcon,
  EmailIcon,
  EyeIcon,
  LockIcon,
  PhoneIcon,
  UserIcon,
} from '../components/AuthIcons';
import {StaticEmblem as BrandEmblem, Wordmark as BrandWordmark} from '../components/LumiasBrand';
import styles from '../styles';
import {authErrorMessage} from '../services/auth';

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
              <BrandEmblem size={28} />
              <BrandWordmark width={104} />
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
                const savedProfile = await upsertUserProfile(credential.user, {
                  name: form.name.trim(),
                  email: form.email.trim(),
                  phone: form.phone.trim(),
                  provider: 'password',
                });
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

export default RegisterScreen;
