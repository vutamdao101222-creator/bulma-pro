import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {Bluetooth, Check, ChevronLeft, Eye, EyeOff, LockKeyhole, RefreshCw, Wifi} from 'lucide-react-native';
import type {User} from '@react-native-firebase/auth';
import {claimDiscoveredDevice} from '../services/devices';
import {connectProvisioningDevice, type DiscoveredDevice, type ProvisioningEvent, type ProvisioningSession, type WifiNetwork} from '../services/provisioning';

type Step = 'connecting' | 'wifi-list' | 'password' | 'sending' | 'wifi' | 'firebase' | 'claiming' | 'done' | 'error';
type Props = {user: User; device: DiscoveredDevice; resetExisting?: boolean; expectedDeviceId?: string; onBack: () => void; onComplete: (deviceId: string) => void};

export default function DeviceProvisioningScreen({user, device, resetExisting = false, expectedDeviceId, onBack, onComplete}: Props) {
  const [step, setStep] = useState<Step>('connecting');
  const [message, setMessage] = useState('Đang kết nối an toàn với Bulma Max…');
  const [networks, setNetworks] = useState<WifiNetwork[]>([]);
  const [selectedSsid, setSelectedSsid] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scanComplete, setScanComplete] = useState(false);
  const sessionRef = React.useRef<ProvisioningSession | undefined>(undefined);
  const timeoutRef = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [stageComplete, setStageComplete] = useState<Record<string, boolean>>({});

  const disconnect = useCallback(() => { void sessionRef.current?.disconnect().catch(() => undefined); }, []);
  useEffect(() => () => { if (timeoutRef.current) clearTimeout(timeoutRef.current); disconnect(); }, [disconnect]);

  const startWifiScan = useCallback(async (active: ProvisioningSession) => {
    setNetworks([]); setScanComplete(false); setStep('wifi-list'); setMessage('ESP32 đang quét các mạng Wi‑Fi nhìn thấy được…');
    await active.scanWifi();
  }, []);

  const onEvent = useCallback(async (event: ProvisioningEvent) => {
    if (event.type === 'network' && event.ssid) {
      const ssid = event.ssid;
      setNetworks(previous => previous.some(network => network.ssid === ssid)
        ? previous.map(network => network.ssid === ssid ? {ssid, rssi: event.rssi ?? -100, secured: event.secured ?? true} : network)
        : [...previous, {ssid, rssi: event.rssi ?? -100, secured: event.secured ?? true}].sort((a, b) => b.rssi - a.rssi));
      return;
    }
    if (event.type === 'scan' && event.state === 'complete') { setScanComplete(true); setMessage('ESP32 \u0111\u00e3 ho\u00e0n t\u1ea5t qu\u00e9t Wi-Fi.'); return; }
    if (event.type === 'stage' && event.state === 'wifi-connecting') { setStep('wifi'); setMessage('ESP32 đang kết nối mạng Wi‑Fi…'); setStageComplete(previous => ({...previous, sent: true})); return; }
    if (event.type === 'stage' && event.state === 'wifi-connected') {
      setStep('firebase'); setMessage('Wi‑Fi đã kết nối. Đang xác thực với Firebase Realtime Database…');
      setStageComplete(previous => ({...previous, wifi: true}));
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(() => { setStep('error'); setMessage('ESP32 chưa xác nhận đăng ký Firebase. Kiểm tra Firebase Authentication và kết nối Internet rồi thử lại.'); }, 70_000);
      return;
    }
    if (event.type === 'stage' && event.state === 'firebase-connecting') { setStep('firebase'); setMessage('Đang xác thực thiết bị với Firebase…'); return; }
    if (event.type === 'stage' && event.state === 'firebase-connected') {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      setStep('claiming'); setMessage(resetExisting ? 'Đang xác nhận quyền owner…' : 'Đang liên kết thiết bị với tài khoản…');
      setStageComplete(previous => ({...previous, firebase: true}));
      const active = sessionRef.current;
      if (!active) return;
      try {
        const idToken = await user.getIdToken();
        if (!resetExisting) await claimDiscoveredDevice(user.uid, event.deviceId || active.identity.deviceId, event.deviceAuthUid || '', 'Lumias Bulma Max');
        await active.authorizeOwner(user.uid, idToken);
        setMessage('Đã gửi xác nhận owner cho ESP32. Đang chờ thiết bị hoàn tất…');
      } catch (error) {
        setStep('error');
        setMessage(error instanceof Error && error.message === 'DEVICE_ALREADY_CLAIMED' ? 'Thiết bị đã thuộc tài khoản khác.' : 'Không thể liên kết owner. Kiểm tra quyền Realtime Database và thử lại.');
      }
      return;
    }
    if (event.type === 'owner' && event.state === 'verified' && resetExisting && sessionRef.current) {
      setStageComplete(previous => ({...previous, owner: true}));
      await startWifiScan(sessionRef.current);
      return;
    }
    if (event.type === 'owner' && event.state === 'verified') setStageComplete(previous => ({...previous, owner: true}));
    if (event.type === 'complete') {
      const id = event.deviceId || event.state || sessionRef.current?.identity.deviceId;
      if (!id) { setStep('error'); setMessage('ESP32 không trả Device ID khi hoàn tất.'); return; }
      setStageComplete({sent: true, wifi: true, firebase: true, owner: true, complete: true});
      setStep('done'); setMessage('Thiết bị đã xác nhận kết nối Wi‑Fi và Firebase.');
      setTimeout(() => onComplete(id), 650);
      return;
    }
    if (event.type === 'error') {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      setStep(event.state?.startsWith('wifi-') ? 'password' : 'error');
      setMessage(event.message || 'ESP32 báo lỗi thiết lập.');
    }
  }, [onComplete, resetExisting, startWifiScan, user]);

  useEffect(() => {
    let live = true;
    void connectProvisioningDevice(device, event => { if (live) void onEvent(event); })
      .then(async active => {
        if (!live) { await active.disconnect(); return; }
        sessionRef.current = active;
        if (expectedDeviceId && active.identity.deviceId !== expectedDeviceId) {
          await active.disconnect(); sessionRef.current = undefined;
          throw new Error('DEVICE_ID_MISMATCH');
        }
        if (resetExisting) {
          setMessage('Đang xác minh owner trước khi cho phép đổi Wi‑Fi…');
          await active.authorizeOwner(user.uid, await user.getIdToken());
        } else await startWifiScan(active);
      })
      .catch(error => {
        if (!live) return;
        setStep('error');
        setMessage(error instanceof Error && error.message === 'DEVICE_IDENTITY_INVALID' ? 'ESP32 không trả về danh tính Bulma Max hợp lệ.' : error instanceof Error && error.message === 'DEVICE_ID_MISMATCH' ? 'Đây không phải thiết bị đã chọn để đặt lại Wi‑Fi.' : 'Không kết nối được thiết bị. Đưa điện thoại lại gần ESP32 rồi thử lại.');
      });
    return () => { live = false; };
  }, [device, expectedDeviceId, onEvent, resetExisting, startWifiScan, user]);

  const submitWifi = async () => {
    const active = sessionRef.current;
    if (!active || !selectedSsid || busy) return;
    setBusy(true); setStep('sending'); setMessage('Đang gửi cấu hình Wi‑Fi trực tiếp qua BLE…');
    try {
      await active.configureWifi(selectedSsid, password);
      setPassword('');
      setStep('wifi'); setMessage('ESP32 đã nhận cấu hình. Đang chờ xác nhận kết nối thật…');
    } catch {
      setStep('password'); setMessage('Chưa gửi được thông tin Wi‑Fi. Hãy thử lại.');
    } finally { setBusy(false); }
  };

  const retryScan = async () => {
    const active = sessionRef.current;
    if (!active) return;
    setBusy(true); setMessage('Đang yêu cầu ESP32 quét Wi‑Fi lại…');
    try { await startWifiScan(active); } catch { setStep('error'); setMessage('Không yêu cầu quét lại được. Hãy kết nối thiết bị lại.'); }
    finally { setBusy(false); }
  };

  const title = useMemo(() => step === 'wifi-list' ? 'Chọn Wi‑Fi' : step === 'password' ? 'Mật khẩu Wi‑Fi' : step === 'done' ? 'Thiết lập hoàn tất' : 'Đang thiết lập', [step]);
  const status = (key: string, label: string) => <View key={key} style={styles.progressRow}><View style={[styles.progressIcon, stageComplete[key] && styles.progressIconDone]}>{stageComplete[key] ? <Check size={14} color="#fff" /> : <View style={styles.progressDot} />}</View><Text style={styles.progressText}>{label}</Text></View>;

  return <View style={styles.root}>
    <View style={styles.header}><Pressable accessibilityLabel="Quay lại" onPress={() => { disconnect(); onBack(); }} style={styles.back}><ChevronLeft color="#201711" size={29} /></Pressable><Text style={styles.headerTitle}>{title}</Text></View>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.deviceCard}><View style={styles.bluetoothIcon}><Bluetooth color="#f07812" size={27} /></View><Text style={styles.deviceName}>{device.advertisedName}</Text><Text style={styles.deviceSubtitle}>Bulma Max · Kết nối Bluetooth BLE</Text></View>
      <Text style={styles.statusMessage}>{message}</Text>
      {step === 'connecting' || step === 'sending' || step === 'wifi' || step === 'firebase' || step === 'claiming' ? <View style={styles.waiting}><ActivityIndicator color="#ff7e17" size="large"/><Text style={styles.waitingText}>{step === 'connecting' ? 'Đang kết nối ESP32…' : step === 'sending' ? 'Đang truyền dữ liệu qua BLE…' : 'Đang chờ phản hồi từ ESP32…'}</Text></View> : null}
      {step === 'wifi-list' ? <View style={styles.section}><View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Mạng ESP32 tìm thấy</Text><Pressable accessibilityLabel="Quét lại Wi‑Fi" onPress={() => void retryScan()}><RefreshCw color="#ee781b" size={20}/></Pressable></View>
        {networks.length ? networks.map(network => <Pressable key={network.ssid} onPress={() => { setSelectedSsid(network.ssid); setStep('password'); setMessage(`Nhập mật khẩu cho ${network.ssid}.`); }} style={styles.networkRow}><Wifi color="#ed7416" size={19}/><View style={styles.networkText}><Text style={styles.networkName}>{network.ssid}</Text><Text style={styles.networkMeta}>{network.secured ? 'Có mật khẩu' : 'Mạng mở'} ? {network.rssi} dBm</Text></View>{network.secured ? <LockKeyhole color="#82776f" size={17}/> : null}</Pressable>) : <View style={styles.empty}>{scanComplete ? null : <ActivityIndicator color="#f47c18"/>}<Text style={styles.emptyText}>{scanComplete ? 'Kh\u00f4ng t\u00ecm th\u1ea5y m\u1ea1ng Wi-Fi. Ch\u1ea1m qu\u00e9t l\u1ea1i \u0111\u1ec3 th\u1eed ti\u1ebfp.' : '\u0110ang ch\u1edd danh s\u00e1ch Wi-Fi t\u1eeb ESP32\u2026'}</Text></View>}
      </View> : null}
      {step === 'password' ? <View style={styles.section}><Text style={styles.sectionTitle}>Mạng đã chọn</Text><View style={styles.selectedNetwork}><Wifi color="#ed7416" size={19}/><Text style={styles.selectedName}>{selectedSsid}</Text></View><Text style={styles.fieldLabel}>Mật khẩu Wi‑Fi</Text><View style={styles.passwordWrap}><TextInput autoCapitalize="none" autoCorrect={false} onChangeText={setPassword} placeholder={networks.find(item => item.ssid === selectedSsid)?.secured ? 'Nhập mật khẩu mạng' : 'Mạng mở có thể để trống'} placeholderTextColor="#a3978e" secureTextEntry={!showPassword} style={styles.passwordInput} value={password}/><Pressable accessibilityLabel={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onPress={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff color="#8b7667" size={20}/> : <Eye color="#8b7667" size={20}/>}</Pressable></View><Pressable disabled={busy} onPress={() => void submitWifi()} style={[styles.primaryButton, busy && styles.disabled]}><Text style={styles.primaryText}>{busy ? 'Đang gửi…' : 'Kết nối thiết bị'}</Text></Pressable><Pressable onPress={() => void retryScan()} style={styles.secondaryButton}><Text style={styles.secondaryText}>Chọn mạng khác</Text></Pressable></View> : null}
      {step === 'error' ? <View style={styles.errorCard}><Text style={styles.errorTitle}>Chưa hoàn tất</Text><Text style={styles.errorText}>{message}</Text><Pressable onPress={() => sessionRef.current ? void startWifiScan(sessionRef.current) : onBack()} style={styles.primaryButton}><Text style={styles.primaryText}>Thử lại</Text></Pressable><Pressable onPress={() => { disconnect(); onBack(); }} style={styles.secondaryButton}><Text style={styles.secondaryText}>Thoát thiết lập</Text></Pressable></View> : null}
      {step === 'done' ? <View style={styles.doneCard}><View style={styles.doneIcon}><Check color="#fff" size={30}/></View><Text style={styles.doneTitle}>Đã kết nối thành công</Text><Text style={styles.doneText}>ESP32 xác nhận đã kết nối Wi‑Fi, Firebase và tài khoản của bạn.</Text></View> : null}
      {['wifi','firebase','claiming','done'].includes(step) ? <View style={styles.progress}>{status('sent','Gửi thông tin mạng qua BLE')}{status('wifi','Kết nối Wi‑Fi')}{status('firebase','Xác thực Firebase')}{status('owner','Liên kết owner')}</View> : null}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  root:{backgroundColor:'#fff8f2',flex:1}, header:{alignItems:'center',flexDirection:'row',paddingHorizontal:14,paddingTop:12,paddingBottom:10},back:{alignItems:'center',height:44,justifyContent:'center',width:44},headerTitle:{color:'#17120f',flex:1,fontSize:21,fontWeight:'900',textAlign:'center',marginRight:44},content:{paddingHorizontal:18,paddingBottom:34},deviceCard:{alignItems:'center',backgroundColor:'#fffdfb',borderColor:'#f6d1b8',borderRadius:22,borderWidth:1,marginTop:12,padding:18},bluetoothIcon:{alignItems:'center',backgroundColor:'#fff0df',borderRadius:20,height:58,justifyContent:'center',width:58},deviceName:{color:'#1b1714',fontSize:19,fontWeight:'900',marginTop:10},deviceSubtitle:{color:'#73675f',fontSize:12,marginTop:3},statusMessage:{color:'#4d433c',fontSize:14,lineHeight:21,marginTop:18,textAlign:'center'},waiting:{alignItems:'center',paddingVertical:30},waitingText:{color:'#73665e',fontSize:13,marginTop:12},section:{backgroundColor:'#fffdfb',borderColor:'#f4d3bd',borderRadius:20,borderWidth:1,marginTop:18,padding:14},sectionHeader:{alignItems:'center',flexDirection:'row',justifyContent:'space-between',marginBottom:7},sectionTitle:{color:'#211913',fontSize:16,fontWeight:'900'},networkRow:{alignItems:'center',borderTopColor:'#f0e1d7',borderTopWidth:StyleSheet.hairlineWidth,flexDirection:'row',minHeight:58,paddingVertical:8},networkText:{flex:1,marginLeft:12},networkName:{color:'#27201a',fontSize:14,fontWeight:'800'},networkMeta:{color:'#8a7c72',fontSize:11,marginTop:3},empty:{alignItems:'center',paddingVertical:24},emptyText:{color:'#766960',fontSize:12,marginTop:9},selectedNetwork:{alignItems:'center',backgroundColor:'#fff3e8',borderRadius:13,flexDirection:'row',marginTop:10,padding:12},selectedName:{color:'#38291e',fontSize:14,fontWeight:'800',marginLeft:10},fieldLabel:{color:'#58473b',fontSize:12,fontWeight:'700',marginTop:17},passwordWrap:{alignItems:'center',borderColor:'#efb891',borderRadius:13,borderWidth:1,flexDirection:'row',marginTop:7,paddingHorizontal:13},passwordInput:{color:'#291d15',flex:1,fontSize:15,minHeight:48},primaryButton:{alignItems:'center',backgroundColor:'#ff7b16',borderRadius:16,marginTop:16,paddingVertical:14},primaryText:{color:'#fff',fontSize:15,fontWeight:'900'},secondaryButton:{alignItems:'center',borderColor:'#e9bb9d',borderRadius:15,borderWidth:1,marginTop:10,paddingVertical:12},secondaryText:{color:'#9a4e27',fontSize:14,fontWeight:'800'},disabled:{opacity:.6},progress:{backgroundColor:'#fffdfb',borderColor:'#f4d3bd',borderRadius:18,borderWidth:1,marginTop:18,padding:14},progressRow:{alignItems:'center',flexDirection:'row',marginVertical:5},progressIcon:{alignItems:'center',borderColor:'#d6c6ba',borderRadius:10,borderWidth:1,height:20,justifyContent:'center',marginRight:10,width:20},progressIconDone:{backgroundColor:'#31a85a',borderColor:'#31a85a'},progressDot:{backgroundColor:'#b2a69d',borderRadius:4,height:7,width:7},progressText:{color:'#645850',fontSize:12},errorCard:{backgroundColor:'#fff1ea',borderColor:'#f0b39a',borderRadius:18,borderWidth:1,marginTop:18,padding:16},errorTitle:{color:'#9c3e25',fontSize:17,fontWeight:'900'},errorText:{color:'#6a4c3d',fontSize:13,lineHeight:19,marginTop:6},doneCard:{alignItems:'center',backgroundColor:'#f4fff3',borderColor:'#bfe5bf',borderRadius:20,borderWidth:1,marginTop:20,padding:22},doneIcon:{alignItems:'center',backgroundColor:'#32a95a',borderRadius:22,height:48,justifyContent:'center',width:48},doneTitle:{color:'#1e4d2d',fontSize:18,fontWeight:'900',marginTop:12},doneText:{color:'#57715c',fontSize:13,lineHeight:19,marginTop:6,textAlign:'center'},
});
