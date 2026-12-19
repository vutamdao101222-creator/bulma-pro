import React from 'react';
import {Pressable, Text, View} from 'react-native';
import {Circle, Defs, LinearGradient, Path, Stop, Svg} from 'react-native-svg';
import {StaticEmblem, Wordmark} from '../components/LumiasBrand';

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

export default RegistrationSuccessScreen;
