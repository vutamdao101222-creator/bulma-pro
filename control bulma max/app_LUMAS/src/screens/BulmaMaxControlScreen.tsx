import React, {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {
  AccessibilityInfo, Animated, AppState, BackHandler, Easing, Modal, Pressable,
  ScrollView, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {ChevronRight, Layers, Power, Timer, X} from 'lucide-react-native';
import {sendDeviceCommand} from '../services/devices';
import type {LumiasDevice} from '../services/devices';
import {ControlQueue, readMode} from './bulma/control';
import type {Feedback, Level, Mode} from './bulma/control';
import {Hero} from './bulma/Hero';
import {ModePad} from './bulma/ModePad';
import {Toggle} from './bulma/Toggle';

type Props = {device:LumiasDevice; user:{uid:string}; onBack:()=>void};
type Sheet = 'settings'|'timer'|'filter';
const titles = {settings:'Cài đặt',timer:'Hẹn giờ tắt',filter:'Bộ lọc'};
const ink = '#21252a';
const orange = '#ff7515';

function describe(mode?:Mode) {
  switch (mode) {
    case 1: return 'Gió nhẹ · Mức 1';
    case 2: return 'Gió vừa · Mức 2';
    case 3: return 'Gió mạnh · Mức 3';
    case 'auto': return 'Chế độ tự động';
    case 'night': return 'Chế độ ngủ';
    default: return 'Chưa có dữ liệu chế độ';
  }
}

function useMotion(enabled:boolean, running:boolean) {
  const phase = useRef(new Animated.Value(0)).current;
  const [active,setActive] = useState(AppState.currentState === 'active');
  // Do not make the first render feel frozen while AccessibilityInfo resolves.
  // The platform result below still wins as soon as it is available.
  const [reduced,setReduced] = useState(false);
  useEffect(() => {
    let live = true;
    let changed = false;
    const app = AppState.addEventListener('change',state => setActive(state === 'active'));
    const a11y = AccessibilityInfo.addEventListener('reduceMotionChanged',next => {
      changed = true;
      setReduced(next);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(next => {
      if (live && !changed) setReduced(next);
    }).catch(() => {});
    return () => { live = false; app.remove(); a11y.remove(); };
  },[]);
  const motion = enabled && active && !reduced;
  useEffect(() => {
    if (!motion || !running) return;
    phase.setValue(0);
    const loop = Animated.loop(Animated.timing(phase,{
      toValue:1,duration:11400,easing:Easing.linear,isInteraction:false,useNativeDriver:true,
    }));
    loop.start();
    return () => loop.stop();
  },[phase,motion,running]);
  return {motion,phase};
}

// A switch between devices or accounts creates completely separate command state.
export default function BulmaMaxControlScreen(props:Props) {
  return <Control key={JSON.stringify([props.user.uid,props.device.id])} {...props}/>;
}

function Control({device,user,onBack}:Props) {
  const {width:windowWidth} = useWindowDimensions();
  const [container,setContainer] = useState(windowWidth);
  const width = Math.min(480,container);
  const pad = Math.round(width*.053);
  const [sheet,setSheet] = useState<Sheet>();
  const [reduce,setReduce] = useState(false);
  const [feedback,setFeedback] = useState<Feedback>({pending:{}});
  const [notice,setNotice] = useState<{text:string}>();
  const [queue] = useState(() => new ControlQueue(device,
    (type,value,signal) => sendDeviceCommand(user.uid,device.id,type,value,signal),
    next => {
      setFeedback(next);
      if (next.message) setNotice({text:next.message});
    },
  ));
  useLayoutEffect(() => {
    queue.resume();
    return () => queue.dispose();
  },[queue]);
  useLayoutEffect(() => {queue.sync(device);},[queue,device]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(undefined),4000);
    return () => clearTimeout(id);
  },[notice]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress',() => {onBack();return true;});
    return () => sub.remove();
  },[onBack]);

  const {pending} = feedback;
  const actualMode = readMode(device);
  const [last,setLast] = useState<Level>(typeof actualMode === 'number' ? actualMode : 2);
  useEffect(() => { if (typeof actualMode === 'number') setLast(actualMode); },[actualMode]);
  // UI intent is deliberately independent from the first Firebase snapshot.
  // A missing status.power/led/childLock must not make the screen feel dead.
  const [localPower,setLocalPower] = useState<boolean>();
  const [localMode,setLocalMode] = useState<Mode>();
  const [localLed,setLocalLed] = useState(false);
  const [localLock,setLocalLock] = useState(false);
  const knownPower = device.powerReported !== false && typeof device.power === 'boolean';
  useEffect(() => {
    if (knownPower) setLocalPower(device.power);
    if (typeof actualMode === 'number' || actualMode === 'auto' || actualMode === 'night') setLocalMode(actualMode);
    if (typeof device.led === 'boolean') setLocalLed(device.led);
    if (typeof device.childLock === 'boolean') setLocalLock(device.childLock);
  },[knownPower,device.power,actualMode,device.led,device.childLock]);
  const selected = pending.mode?.target;
  const mode = selected?.key === 'mode' ? selected.value : actualMode ?? localMode ?? last;
  const pendingPower = pending.power?.target;
  const visualPower = pendingPower?.key === 'power'
    ? pendingPower.value
    : knownPower ? device.power : localPower ?? true;
  const running = device.online && visualPower;
  const ledIntent = pending.led?.target;
  const lockIntent = pending.childLock?.target;
  const led = ledIntent?.key === 'led' ? ledIntent.value : device.led ?? localLed;
  const lock = lockIntent?.key === 'childLock' ? lockIntent.value : device.childLock ?? localLock;
  const guarded = Boolean(pending.power || pending.childLock || lock);
  const {phase,motion} = useMotion(!sheet && !reduce,running);
  const filter = typeof device.filterLife === 'number' && device.filterLife >= 0 && device.filterLife <= 100
    ? device.filterLife : undefined;
  const name = device.name.trim() && device.name !== device.id ? device.name : 'Bulma Max';
  const waiting = pending.power ?? pending.childLock ?? pending.mode ?? pending.led;
  const status = !device.online ? 'Ngoại tuyến'
    : pending.power ? (visualPower ? 'Đang bật…' : 'Đang tắt…') : running ? 'Đang bật' : 'Đã tắt';
  const detail = !device.online ? 'Kiểm tra kết nối của máy' : !knownPower ? 'Đang hiển thị trạng thái tạm thời'
    : pending.power ? 'Lệnh nguồn'
    : pending.childLock ? (lock ? 'Đang bật khóa trẻ em…' : 'Đang mở khóa…')
    : device.childLock ? 'Khóa trẻ em đang bật' : running ? describe(mode) : 'Chạm nút nguồn để bật';
  const message = waiting ? (waiting.phase === 'sending' ? 'Đang gửi' : 'Chờ máy') : '';
  const powerDisabled = !device.online || guarded;
  const requestMode = useCallback((intent:Parameters<ControlQueue['request']>[0]) => {
    if (intent.key === 'mode') setLocalMode(intent.value);
    queue.request(intent);
  },[queue]);
  const requestPower = useCallback((value:boolean) => {
    setLocalPower(value);
    queue.request({key:'power',value});
  },[queue]);
  const changeLed = useCallback((value:boolean) => {
    setLocalLed(value);
    queue.request({key:'led',value});
  },[queue]);
  const changeLock = useCallback((value:boolean) => {
    setLocalLock(value);
    queue.request({key:'childLock',value});
  },[queue]);
  const settings = useCallback(() => setSheet('settings'),[]);
  const close = () => setSheet(undefined);
  return <SafeAreaView style={s.root}>
    <ScrollView style={s.root} contentContainerStyle={s.center} showsVerticalScrollIndicator={false}
      removeClippedSubviews
      onLayout={event => {const measured = event.nativeEvent.layout.width; if (measured > 0) setContainer(measured);}}>
      <Hero width={width} name={name} online={device.online} pm1_0={device.pm1_0} running={running}
        phase={phase} onBack={onBack} onSettings={settings}/>
      <View style={[s.panel,{width,marginTop:-width*.035,paddingHorizontal:pad}]}>
        <View style={s.top}>
          <View style={s.summary} accessibilityLiveRegion="polite">
            <Text style={s.title}>{status}</Text>
            <Text style={s.detail}>{detail}{message ? ' · '+message : ''}</Text>
          </View>
          <Pressable testID="bulma-power" accessibilityLabel={running ? 'Tắt máy' : 'Bật máy'}
            disabled={powerDisabled} accessibilityRole="button" accessibilityState={{disabled:powerDisabled,busy:!!pending.power}}
            android_ripple={{color:'#ffffff66'}} onPressIn={() => requestPower(!visualPower)}
            style={({pressed}) => [s.power,{backgroundColor:running ? orange : '#373d43'},powerDisabled && s.dim,pressed && s.pressed]}>
            <Power size={28} color="#fff" strokeWidth={2}/>
          </Pressable>
        </View>
        <ModePad width={width-2*pad} mode={running ? mode : undefined}
          lastLevel={typeof mode === 'number' ? mode : last} disabled={!running || guarded}
          motion={motion} phase={phase} request={requestMode}/>
        <Pressable style={s.row} accessibilityRole="button" android_ripple={{color:'#0000000a'}} onPressIn={() => setSheet('timer')}>
          <View style={s.icon}><Timer color={ink} size={22} strokeWidth={1.7}/></View>
          <Text style={s.rowLabel}>Hẹn giờ tắt</Text><Text style={s.hint}>Chưa hỗ trợ</Text>
          <ChevronRight size={17} color="#777f87"/>
        </Pressable>
        <Toggle kind="led" motion={motion} disabled={!running || guarded} busy={!!pending.led} value={led} onChange={changeLed}/>
        <Toggle kind="lock" motion={motion} disabled={!device.online || !!pending.power} busy={!!pending.childLock}
          value={lock} onChange={changeLock}/>
        <Pressable style={s.row} accessibilityRole="button" android_ripple={{color:'#0000000a'}} onPressIn={() => setSheet('filter')}>
          <View style={s.icon}><Layers color={ink} size={22} strokeWidth={1.7}/></View>
          <Text style={s.rowLabel}>Bộ lọc</Text>
          <View style={s.rail}>{filter !== undefined && <View style={[s.life,{width:(filter+'%') as `${number}%`}]} />}</View>
          <Text style={s.hint}>{filter === undefined ? '—' : filter+'%'}</Text><ChevronRight size={17} color="#777f87"/>
        </Pressable>
      </View>
    </ScrollView>
    {notice && <View accessibilityRole="alert" accessibilityLiveRegion="assertive" pointerEvents="none" style={s.notice}>
      <Text style={s.noticeText}>{notice.text}</Text>
    </View>}
    {sheet && <Modal visible transparent animationType="slide" onRequestClose={close}>
      <View style={s.backdrop}>
        <Pressable accessibilityLabel="Đóng" accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={close}/>
        <SafeAreaView edges={['bottom','left','right']} style={s.sheet}>
          <View style={s.sheetHeading}>
            <Text style={[s.title,s.summary]}>{titles[sheet]}</Text>
            <Pressable accessibilityLabel="Đóng" accessibilityRole="button" onPress={close} style={s.close}><X size={22} color={ink}/></Pressable>
          </View>
          {sheet === 'settings' ? <>
            <Toggle kind="motion" value={reduce} onChange={setReduce} motion={false}/>
            <Text style={s.copy}>Tùy chọn này áp dụng đến khi bạn rời màn hình. Ứng dụng vẫn tuân theo cài đặt giảm chuyển động của điện thoại.</Text>
          </> : <Text style={s.copy}>{sheet === 'timer'
            ? 'Phiên bản này chưa hỗ trợ hẹn giờ từ ứng dụng. Bạn có thể dùng nút hẹn giờ trên máy nếu có.'
            : filter === undefined ? 'Chưa nhận được thông tin bộ lọc.' : 'Tuổi thọ bộ lọc còn '+filter+'% theo dữ liệu gần nhất từ máy.'}</Text>}
        </SafeAreaView>
      </View>
    </Modal>}
  </SafeAreaView>;
}

const s = StyleSheet.create({
  root:{flex:1,backgroundColor:'#fbfaf8'},
  center:{alignItems:'center',flexGrow:1},
  panel:{flexGrow:1,backgroundColor:'#fff',borderTopLeftRadius:26,borderTopRightRadius:26,paddingBottom:12},
  top:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:16,minHeight:88},
  title:{fontSize:23,fontWeight:'700',letterSpacing:-.65,color:ink},
  summary:{flex:1},
  detail:{marginTop:3,fontSize:14,color:'#5d6770'},
  power:{width:54,height:54,alignItems:'center',justifyContent:'center',borderRadius:27,overflow:'hidden'},
  dim:{opacity:.55},
  pressed:{opacity:.75,transform:[{scale:.96}]},
  row:{minHeight:57,paddingVertical:10,flexDirection:'row',alignItems:'center',gap:11,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:'#dedfe1'},
  rowLabel:{fontSize:16,fontWeight:'600',flex:1,color:ink},
  icon:{width:26,alignItems:'center'},
  rail:{backgroundColor:'#eceeed',width:'29%',height:6,borderRadius:3,overflow:'hidden'},
  life:{backgroundColor:'#21c58c',height:'100%',borderRadius:3},
  hint:{fontSize:14,color:'#57616b'},
  notice:{position:'absolute',bottom:44,left:22,right:22,padding:14,borderRadius:17,backgroundColor:'#1e2931'},
  noticeText:{color:'#fff',fontSize:15,textAlign:'center'},
  backdrop:{flex:1,backgroundColor:'#16233152',alignItems:'center',justifyContent:'flex-end'},
  sheet:{backgroundColor:'white',width:'100%',maxWidth:520,paddingHorizontal:22,paddingVertical:18,borderTopLeftRadius:26,borderTopRightRadius:26},
  sheetHeading:{flexDirection:'row',alignItems:'center',marginBottom:10},
  close:{width:46,height:46,alignItems:'center',justifyContent:'center',backgroundColor:'#f5f5f4',borderRadius:24},
  copy:{fontSize:16,color:'#414b53',lineHeight:24,marginBottom:18},
});
