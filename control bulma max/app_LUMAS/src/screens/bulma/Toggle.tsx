import React, {memo, useEffect, useMemo, useRef} from 'react';
import {Animated, Easing, Pressable, StyleSheet, Text, View} from 'react-native';
import {Lightbulb} from 'lucide-react-native';

const accent = '#ff7515';
const ink = '#24292e';
type Props = {
  kind:'lock'|'led'|'motion';
  value?:boolean;
  disabled?:boolean;
  motion:boolean;
  busy?:boolean;
  onChange:(next:boolean)=>void;
};

function Padlock({position,locked}:{position:Animated.Value;locked:boolean}) {
  const color = locked ? '#d15404' : ink;
  // The shackle pivots about the right leg. It drops into place after the flip.
  const poses = useMemo(() => ({
    shift:position.interpolate({inputRange:[0,1],outputRange:[-3,0]}),
    down:position.interpolate({inputRange:[0,.78,1],outputRange:[-3,-3,0]}),
    flip:position.interpolate({inputRange:[0,.82,1],outputRange:['0deg','180deg','180deg']}),
  }),[position]);
  return <Animated.View renderToHardwareTextureAndroid style={[s.lock,{transform:[{translateX:poses.shift}]}]}>
    <Animated.View style={[s.pivot,{transform:[{perspective:70},{translateY:poses.down},{rotateY:poses.flip}]}]}>
      <View style={[s.shackle,{borderColor:color}]}/>
    </Animated.View>
    <View style={[s.body,{borderColor:color}]}><View style={[s.pin,{backgroundColor:color}]}/></View>
  </Animated.View>;
}

export const Toggle = memo(function Toggle({kind,value,disabled=false,motion,busy=false,onChange}:Props) {
  const label = kind === 'lock' ? 'Khóa trẻ em' : kind === 'led' ? 'Đèn LED' : 'Giảm chuyển động';
  const position = useRef(new Animated.Value(value ? 1 : 0)).current;
  const translateX = useMemo(() => position.interpolate({inputRange:[0,1],outputRange:[0,20]}),[position]);
  useEffect(() => {
    const toValue = value ? 1 : 0;
    if (!motion) { position.setValue(toValue); return; }
    const tween = Animated.timing(position,{toValue,duration:kind === 'lock' ? 310 : 180,
      useNativeDriver:true,isInteraction:false,easing:Easing.inOut(Easing.cubic)});
    tween.start();
    return () => tween.stop();
  },[position,value,motion,kind]);
  const inactive = disabled || busy || value === undefined;
  return <Pressable accessibilityRole={value === undefined ? 'text' : 'switch'} testID={'bulma-'+kind}
    accessibilityLabel={label+(value === undefined ? ', chưa có dữ liệu' : '')}
    accessibilityState={{checked:value,disabled:inactive,busy}} disabled={inactive}
    android_ripple={{color:'#0000000c'}} onPressIn={() => onChange(!value)}
    style={({pressed}) => [s.row,disabled && s.disabled,pressed && s.pressed]}>
    {kind === 'lock' && <Padlock position={position} locked={Boolean(value)}/>}
    {kind === 'led' && <View style={s.icon}><Lightbulb size={23} strokeWidth={1.75} color={value ? '#d15404' : ink}/></View>}
    <Text style={s.name}>{label}</Text>
    {busy && <Text style={s.busy}>Chờ máy</Text>}
    {value === undefined ? <Text style={s.busy}>—</Text> :
      <View style={[s.track,{backgroundColor:value ? accent : '#d1d4d6'}]}>
        <Animated.View renderToHardwareTextureAndroid style={[s.knob,{transform:[{translateX}]}]}/>
      </View>}
  </Pressable>;
});

const s = StyleSheet.create({
  row:{minHeight:57,paddingVertical:10,flexDirection:'row',alignItems:'center',gap:11,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:'#dedfe1'},
  disabled:{opacity:.55},
  pressed:{opacity:.72},
  name:{flex:1,color:ink,fontWeight:'600',fontSize:16},
  busy:{fontSize:12,color:'#6b7278'},
  track:{width:49,height:29,borderRadius:15,justifyContent:'center',paddingHorizontal:3},
  knob:{height:23,width:23,borderRadius:12,backgroundColor:'#fff'},
  icon:{width:26,alignItems:'center'},
  lock:{height:28,width:26},
  body:{position:'absolute',top:12,left:4,width:18,height:13,borderRadius:4,borderWidth:1.8,alignItems:'center',justifyContent:'center'},
  pin:{width:2.6,height:4.2,borderRadius:1.4},
  pivot:{position:'absolute',top:4,left:6,width:24,height:12},
  shackle:{width:12,height:11,left:11,top:0,borderTopLeftRadius:6,borderTopRightRadius:6,borderWidth:1.8,borderBottomWidth:0},
});
