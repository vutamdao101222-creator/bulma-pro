import React, {memo, useMemo} from 'react';
import {Animated, Image, Pressable, StyleSheet, Text, View} from 'react-native';
import {ChevronLeft, Leaf, Settings} from 'lucide-react-native';

const brand = require('./assets/lumias.png');
const background = require('./assets/bulma.jpg');
const glass = require('./assets/glass.png');
const glint = require('./assets/glint.png');
type Props = {
  width:number;
  name:string;
  phase:Animated.Value;
  pm1_0?:number;
  online:boolean;
  running:boolean;
  onBack:()=>void;
  onSettings:()=>void;
};

const Meter = memo(function Meter({width:w,phase,running,online,pm1_0}:Omit<Props,'name'|'onBack'|'onSettings'>) {
  const rotate = useMemo(() => phase.interpolate({inputRange:[0,1],outputRange:['0deg','1080deg']}),[phase]);
  const valid = running && typeof pm1_0 === 'number' && Number.isFinite(pm1_0) && pm1_0 >= 0;
  const value = valid ? String(pm1_0).replace('.',',') : '—';
  const label = !online ? 'Ngoại tuyến' : !running ? 'Tạm dừng' : valid ? 'Đang lọc' : 'Chờ dữ liệu';
  const size = .49*w;
  const ring = {width:size*1.12,height:size*1.12,left:-size*.06,top:-size*.06};
  return <View accessible accessibilityLabel={'PM1.0 '+(valid ? value+' microgam trên mét khối, ':'')+label}
    style={[s.meter,{width:size,height:size,left:w*.024,top:w*.374}]}>
    {valid ? <>
      <Image source={glass} fadeDuration={0} style={[s.art,ring]}/>
      <Animated.Image source={glint} fadeDuration={0} renderToHardwareTextureAndroid
        style={[s.art,ring,{transform:[{rotate}]}]}/>
    </> : <View style={[s.placeholder,{width:size*.89,height:size*.89,borderRadius:size/2}]} />}
    <Text allowFontScaling={false} style={[s.caption,{fontSize:w*.034}]}>PM1.0</Text>
    <Text numberOfLines={1} adjustsFontSizeToFit allowFontScaling={false}
      style={[s.value,{fontSize:w*.135,lineHeight:w*.152,letterSpacing:-w*.006}]}>{value}</Text>
    {valid && <Text allowFontScaling={false} style={[s.unit,{fontSize:w*.033}]}>µg/m³</Text>}
    <View style={[s.condition,{marginTop:w*.018}]}>
      {valid && <Leaf size={w*.036} strokeWidth={2} color="#00804c"/>}
      <Text allowFontScaling={false} style={[s.caption,{fontSize:w*.033,color:valid ? '#00784b' : '#616b74'}]}>{label}</Text>
    </View>
  </View>;
});

export const Hero = memo(function Hero({width:w,name,phase,running,pm1_0,online,onBack,onSettings}:Props) {
  const logoW = w*.30;
  const logoH = logoW*52/262;
  return <View style={{width:w,height:w*.98,overflow:'hidden',backgroundColor:'#f9f7f3'}}>
    <Image source={background} accessible={false} fadeDuration={0} style={[s.art,{height:w,width:w}]}/>
    <View style={[s.top,{height:Math.max(52,w*.154),paddingHorizontal:w*.018}]}>
      <Pressable testID="bulma-back" accessibilityRole="button" accessibilityLabel="Quay lại" onPress={onBack}
        android_ripple={{color:'#00000012',borderless:true}} style={s.icon}><ChevronLeft size={25} color="#202326"/></Pressable>
      <Image source={brand} accessible accessibilityLabel="Lumias" accessibilityRole="image"
        fadeDuration={0} resizeMode="contain" style={{width:logoW,height:logoH}}/>
      <Pressable testID="bulma-settings" accessibilityRole="button" accessibilityLabel="Cài đặt" onPress={onSettings}
        android_ripple={{color:'#00000012',borderless:true}} style={s.icon}><Settings size={23} strokeWidth={1.7} color="#202326"/></Pressable>
    </View>
    <View style={[s.heading,{left:w*.058,top:w*.193,maxWidth:w*.58}]}>
      <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.12}
        style={{fontWeight:'700',letterSpacing:-w*.0028,color:'#191d21',fontSize:w*.070}}>{name}</Text>
      <View style={[s.condition,{marginTop:w*.012}]}>
        <View style={[s.dot,{backgroundColor:online ? '#10bc7b' : '#a5a9af'}]}/>
        <Text maxFontSizeMultiplier={1.2} style={{color:'#30373e',fontSize:w*.035}}>{online ? 'Đã kết nối' : 'Mất kết nối'}</Text>
      </View>
    </View>
    <Meter width={w} phase={phase} online={online} running={running} pm1_0={pm1_0}/>
  </View>;
});

const s = StyleSheet.create({
  top:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  icon:{width:48,height:48,justifyContent:'center',alignItems:'center'},
  art:{position:'absolute',left:0,top:0},
  heading:{position:'absolute'},
  condition:{flexDirection:'row',alignItems:'center',gap:5},
  dot:{width:8,height:8,borderRadius:4},
  meter:{position:'absolute',justifyContent:'center',alignItems:'center'},
  placeholder:{position:'absolute',borderWidth:3,borderColor:'#dadedd',backgroundColor:'#ffffff88'},
  caption:{fontWeight:'600',color:'#425464'},
  value:{textAlign:'center',fontWeight:'700',color:'#162532',maxWidth:'76%',fontVariant:['tabular-nums'],includeFontPadding:false},
  unit:{fontWeight:'500',color:'#536676'},
});
