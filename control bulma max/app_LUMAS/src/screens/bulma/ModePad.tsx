import React, {memo, useEffect, useMemo, useRef, useState} from 'react';
import {Animated, Easing, Image, PanResponder, Pressable, StyleSheet, Text, View} from 'react-native';
import {Fan, Moon, Sparkles} from 'lucide-react-native';
import {levelAt} from './control';
import type {Intent, Level, Mode} from './control';

const orange = '#ff7716';
const deep = '#ad4100';
const dark = '#23272b';
const tabs = [
  {label:'Tự động', Icon:Sparkles},
  {label:'Ngủ', Icon:Moon},
  {label:'Quạt', Icon:Fan},
];
const levels = [
  {n:1, name:'Nhẹ',  off:require('./assets/dial1_off.png'), on:require('./assets/dial1_on.png')},
  {n:2, name:'Vừa',  off:require('./assets/dial2_off.png'), on:require('./assets/dial2_on.png')},
  {n:3, name:'Mạnh', off:require('./assets/dial3_off.png'), on:require('./assets/dial3_on.png')},
] as const;
const idleWheel = require('./assets/wheel_off.png');
const litWheel = require('./assets/wheel_on.png');
type Props = {
  width:number;
  mode?:Mode;
  lastLevel:Level;
  disabled:boolean;
  motion:boolean;
  phase:Animated.Value;
  request:(intent:Intent) => void;
};

function indexOf(mode?:Mode) {
  return mode === 'auto' ? 0 : mode === 'night' ? 1 : mode ? mode + 1 : 2;
}

// Only this selected wheel is connected to the continuous rotation node.
const Rotor = memo(function Rotor({level, phase}:{level:Level; phase:Animated.Value}) {
  const rotate = useMemo(() => phase.interpolate({
    inputRange:[0,1], outputRange:['0deg',String(360 * (level === 1 ? 3 : level === 2 ? 6 : 11))+'deg'],
  }),[phase,level]);
  return <Animated.Image source={litWheel} fadeDuration={0} renderToHardwareTextureAndroid
    style={[s.cover,{transform:[{rotate}]}]} />;
});

const Stripes = memo(function Stripes() {
  return <View style={s.stripes}>
    {Array.from({length:28},(_,i) => <View key={i} style={[s.stripe,{left:i * 12}]} />)}
  </View>;
});

export const ModePad = memo(function ModePad({width,mode,lastLevel,disabled,motion,phase,request}:Props) {
  const [preview,setPreview] = useState<Level>();
  const showing = disabled ? mode : preview ?? mode;
  const tab = showing === undefined ? -1 : Math.min(2,indexOf(showing));
  const destination = indexOf(showing);
  const position = useRef(new Animated.Value(destination)).current;
  const cell = width / 3;
  const tabW = (width - 8) / 3;
  const dial = Math.min(66,Math.max(50,cell * .54));

  useEffect(() => {
    if (!motion || disabled || showing === undefined) {
      position.setValue(destination);
      return;
    }
    // One interruptible transition for both the mode indicator and the speed ribbon.
    const animation = Animated.timing(position,{
      toValue:destination,duration:preview ? 110 : 280,easing:Easing.out(Easing.cubic),
      useNativeDriver:true,isInteraction:false,
    });
    animation.start();
    return () => animation.stop();
  },[position,destination,motion,disabled,preview,showing]);

  const slide = useMemo(() => position.interpolate({
    inputRange:[0,1,2,4],outputRange:[0,tabW,2*tabW,2*tabW],extrapolate:'clamp',
  }),[position,tabW]);
  const flow = useMemo(() => position.interpolate({
    inputRange:[0,2,4],outputRange:[-2*cell,-2*cell,0],extrapolate:'clamp',
  }),[position,cell]);

  // Capture only a horizontal drag. Responder termination cancels without sending.
  // React 19's RN 0.89 View type no longer exposes measure on the component
  // constructor type. The mounted native ref still provides measure().
  const row = useRef<any>(null);
  const bounds = useRef<{left:number;width:number} | undefined>(undefined);
  const lastPreview = useRef<Level | undefined>(undefined);
  const measure = () => row.current?.measure((_x:number,_y:number,w:number,_h:number,pageX:number) => {
    if (w > 0 && Number.isFinite(pageX)) bounds.current = {left:pageX,width:w};
  });
  useEffect(() => {
    if (disabled) {lastPreview.current = undefined; setPreview(undefined);}
  },[disabled]);
  const responder = useMemo(() => {
    const hit = (pageX:number) => {
      const r = bounds.current;
      return r ? levelAt(pageX-r.left,r.width) : undefined;
    };
    const clear = () => {lastPreview.current = undefined; setPreview(undefined);};
    const update = (pageX:number) => {
      const level = hit(pageX);
      if (level && level !== lastPreview.current) {
        lastPreview.current = level;
        setPreview(level);
      }
    };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture:(_,g) =>
        !disabled && g.numberActiveTouches === 1 && Math.abs(g.dx)>8 && Math.abs(g.dx)>1.4*Math.abs(g.dy),
      onPanResponderGrant:(_,g) => update(g.moveX),
      onPanResponderMove:(_,g) => update(g.moveX),
      onPanResponderRelease:(_,g) => {
        const value = hit(g.moveX);
        clear();
        if (value && !disabled) request({key:'mode',value});
      },
      onPanResponderTerminate:clear,
      onPanResponderTerminationRequest:() => true,
    });
  },[disabled,request]);

  return <View style={[{width},disabled && s.dim]}>
    <View style={s.tabs}>
      {tab >= 0 && <Animated.View pointerEvents="none" renderToHardwareTextureAndroid
        style={[s.highlight,{width:tabW,transform:[{translateX:slide}]}]} />}
      {tabs.map(({label,Icon},i) => {
        const selected = tab === i;
        return <Pressable key={label} testID={'bulma-tab-'+i}
          accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{selected,disabled}}
          disabled={disabled}
          style={({pressed}) => [s.tab,pressed && s.press]}
          onPressIn={() => request({key:'mode',value:i === 0 ? 'auto' : i === 1 ? 'night' : lastLevel})}>
          <Icon size={Math.min(22,tabW*.20)} strokeWidth={1.8} color={selected ? orange : dark}/>
          <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.25}
            style={[s.tabText,{fontSize:Math.min(14,tabW*.128)},selected && s.selected]}>{label}</Text>
        </Pressable>;
      })}
    </View>
    <View ref={row} collapsable={false} onLayout={measure} style={s.speeds} {...responder.panHandlers}>
      <View pointerEvents="none" style={[s.track,{width:2*cell,left:cell/2,top:dial/2-5}]}>
        <Animated.View renderToHardwareTextureAndroid style={[s.ribbon,{transform:[{translateX:flow}]}]}><Stripes/></Animated.View>
      </View>
      {levels.map(({n,name,on,off}) => {
        const selected = showing === n;
        return <Pressable key={n} testID={'bulma-speed-'+n} accessibilityRole="radio"
          accessibilityLabel={'Quạt '+name.toLowerCase()} accessibilityState={{checked:selected,disabled}}
          disabled={disabled}
          style={({pressed}) => [s.speed,pressed && s.press]}
          onPressIn={() => request({key:'mode',value:n})}>
          <View pointerEvents="none" style={{width:dial,height:dial}}>
            <Image style={s.cover} source={selected ? on : off} fadeDuration={0} />
            {selected ? <Rotor level={n} phase={phase}/> : <Image style={s.cover} source={idleWheel} fadeDuration={0}/>}
          </View>
          <Text style={[s.speedText,selected && s.selected]}>{name}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
});

const s = StyleSheet.create({
  cover:{position:'absolute',width:'100%',height:'100%',top:0,left:0},
  dim:{opacity:.52},
  // Keep press feedback translucent. A persistent rectangular fill here is
  // visible behind the selected dial when Pressable rerenders on onPressIn.
  // The Android ripple already supplies the touch highlight.
  press:{opacity:.72},
  tabs:{borderRadius:19,padding:4,backgroundColor:'#f3f3f2',flexDirection:'row'},
  tab:{flex:1,minHeight:46,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,borderRadius:15,overflow:'hidden'},
  tabText:{color:dark,fontWeight:'600',flexShrink:1},
  highlight:{position:'absolute',left:4,top:4,bottom:4,backgroundColor:'#fff',borderWidth:1,borderColor:'#ffb478',borderRadius:15},
  speeds:{flexDirection:'row',marginTop:15,marginBottom:13},
  track:{height:10,borderRadius:5,backgroundColor:'#f1efed',position:'absolute',overflow:'hidden'},
  ribbon:{width:'100%',height:'100%',backgroundColor:'#ff9744',overflow:'hidden'},
  stripes:{flex:1,overflow:'hidden'},
  stripe:{position:'absolute',height:18,width:4,top:-4,backgroundColor:'#ffffff5e',transform:[{rotate:'25deg'}]},
  speed:{flex:1,alignItems:'center',justifyContent:'center',gap:5,borderRadius:18,overflow:'hidden',paddingBottom:4},
  speedText:{fontSize:14,fontWeight:'500',color:'#41474d'},
  selected:{color:deep,fontWeight:'700'},
});
