import React, {useEffect, useRef, useState} from 'react';
import {
  Alert,
  Animated,
  Easing,
  Image,
  ImageBackground,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {WebView} from 'react-native-webview';
import {User} from '@react-native-firebase/auth';
import {ChevronRight, Fan, Leaf, Thermometer} from 'lucide-react-native';
import {Ellipse, G, Path, Svg} from 'react-native-svg';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {StaticEmblem, Wordmark} from '../components/LumiasBrand';
import {getDeviceImage} from '../config/deviceCatalog';
import {linkDeviceToUser, LumiasDevice, removeDevice, sendPowerCommand, subscribeToUserDevices} from '../services/devices';
import {discoverNearbyDevices, type DiscoveredDevice, type DiscoveryStatus} from '../services/provisioning';
import DeviceProvisioningScreen from './DeviceProvisioningScreen';
import BulmaMaxControlScreen from './BulmaMaxControlScreen';

const directionalAirflowUri = 'file:///android_asset/directional-airflow.html';
const emptyDevicesImage = require('../assets/empty-devices-transparent.png');
const deviceCardBackground = require('../../ảnh/nen_thiet_bi_cua_toi.png');
const powerButtonImage = require('../../ảnh/7cd67133-22e0-4bcb-b862-fcf56d498a13.png');
const addDeviceReferenceUri = 'file:///android_asset/add-device-reference.html';
const addDeviceReferenceScript = `
  (function () {
    var svg = document.querySelector('svg.screen');
    var images = svg ? svg.querySelectorAll('image') : [];
    if (images[1]) {
      images[1].setAttribute('id', 'lumiasPhoneAsset');
      images[1].removeAttribute('opacity');
    }
    if (svg && !svg.querySelector('#lumiasDiscoveryAsset')) {
      var icon = document.createElementNS('http://www.w3.org/2000/svg', 'image');
      icon.setAttribute('id', 'lumiasDiscoveryAsset');
      icon.setAttribute('href', 'file:///android_asset/add-device-discovery-icon.png');
      icon.setAttribute('x', '204');
      icon.setAttribute('y', '149');
      icon.setAttribute('width', '57');
      icon.setAttribute('height', '57');
      icon.setAttribute('preserveAspectRatio', 'none');
      icon.setAttribute('pointer-events', 'none');
      svg.appendChild(icon);
    }
    if (svg && !svg.querySelector('#lumiasScanCardOverride')) {
      var ns = 'http://www.w3.org/2000/svg';
      var group = document.createElementNS(ns, 'g');
      group.setAttribute('id', 'lumiasScanCardOverride');

      // The supplied artwork contains the original scan card as a raster layer.
      // Paint over only that region, then redraw a more compact, native-looking card.
      var cover = document.createElementNS(ns, 'rect');
      cover.setAttribute('x', '0');
      cover.setAttribute('y', '620');
      cover.setAttribute('width', '464');
      cover.setAttribute('height', '142');
      cover.setAttribute('fill', '#fef8f5');
      group.appendChild(cover);

      var card = document.createElementNS(ns, 'rect');
      card.setAttribute('x', '24');
      card.setAttribute('y', '644');
      card.setAttribute('width', '416');
      card.setAttribute('height', '86');
      card.setAttribute('rx', '25');
      card.setAttribute('fill', '#fffdfb');
      card.setAttribute('stroke', '#ffffff');
      card.setAttribute('stroke-width', '1');
      group.appendChild(card);

      var wave = document.createElementNS(ns, 'path');
      wave.setAttribute('d', 'M245 730 C310 705 365 688 440 676 L440 730 Z');
      wave.setAttribute('fill', '#ffefdD');
      group.appendChild(wave);

      var iconBg = document.createElementNS(ns, 'rect');
      iconBg.setAttribute('x', '38');
      iconBg.setAttribute('y', '660');
      iconBg.setAttribute('width', '54');
      iconBg.setAttribute('height', '54');
      iconBg.setAttribute('rx', '18');
      iconBg.setAttribute('fill', '#fff0df');
      group.appendChild(iconBg);

      var scanIcon = document.createElementNS(ns, 'path');
      scanIcon.setAttribute('d', 'M50 679 V674 Q50 670 54 670 H62 M80 670 H86 Q90 670 90 674 V680 M90 700 V706 Q90 710 86 710 H78 M62 710 H54 Q50 710 50 706 V700 M60 690 H80');
      scanIcon.setAttribute('fill', 'none');
      scanIcon.setAttribute('stroke', '#ff8500');
      scanIcon.setAttribute('stroke-width', '3.2');
      scanIcon.setAttribute('stroke-linecap', 'round');
      scanIcon.setAttribute('stroke-linejoin', 'round');
      group.appendChild(scanIcon);

      var label = document.createElementNS(ns, 'text');
      label.setAttribute('x', '120');
      label.setAttribute('y', '697');
      label.setAttribute('fill', '#160f0d');
      label.setAttribute('font-family', 'Arial, sans-serif');
      label.setAttribute('font-size', '22');
      label.setAttribute('font-weight', '800');
      label.textContent = 'Quét để thêm';
      group.appendChild(label);

      var arrow = document.createElementNS(ns, 'circle');
      arrow.setAttribute('cx', '414');
      arrow.setAttribute('cy', '687');
      arrow.setAttribute('r', '14');
      arrow.setAttribute('fill', '#ff8500');
      group.appendChild(arrow);

      var chevron = document.createElementNS(ns, 'path');
      chevron.setAttribute('d', 'M410 680 L417 687 L410 694');
      chevron.setAttribute('fill', 'none');
      chevron.setAttribute('stroke', '#ffffff');
      chevron.setAttribute('stroke-width', '2.8');
      chevron.setAttribute('stroke-linecap', 'round');
      chevron.setAttribute('stroke-linejoin', 'round');
      group.appendChild(chevron);

      svg.appendChild(group);
    }
    if (svg && !svg.__lumiasTouchRouter) {
      svg.__lumiasTouchRouter = true;
      svg.addEventListener('click', function (event) {
        var box = svg.getBoundingClientRect();
        var x = (event.clientX - box.left) * 464 / box.width;
        var y = (event.clientY - box.top) * 824 / box.height;
        var action = '';
        if (x < 92 && y < 145) action = 'back';
        else if (x > 365 && y < 145) action = 'help';
        else if (x > 320 && y < 145) action = 'search';
        else if (y > 620) action = 'scan';
        if (action && window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(action);
        }
      });
    }
    window.__lumiasSetScanState = function (state) {
      var phone = document.querySelector('#lumiasPhoneAsset');
      if (phone) {
        phone.setAttribute('opacity', state === 'notFound' ? '0' : '1');
      }
      var old = document.querySelector('#lumiasNotFoundOverlay');
      if (old && old.parentNode) old.parentNode.removeChild(old);
      if (!svg || state !== 'notFound') return;
      var ns = 'http://www.w3.org/2000/svg';
      var overlay = document.createElementNS(ns, 'g');
      overlay.setAttribute('id', 'lumiasNotFoundOverlay');
      var defs = document.createElementNS(ns, 'defs');
      var retryGradient = document.createElementNS(ns, 'radialGradient');
      retryGradient.setAttribute('id', 'lumiasRetryGradient');
      retryGradient.setAttribute('cx', '34%');
      retryGradient.setAttribute('cy', '26%');
      retryGradient.setAttribute('r', '82%');
      var stopTop = document.createElementNS(ns, 'stop');
      stopTop.setAttribute('offset', '0%');
      stopTop.setAttribute('stop-color', '#ffd15a');
      retryGradient.appendChild(stopTop);
      var stopMid = document.createElementNS(ns, 'stop');
      stopMid.setAttribute('offset', '48%');
      stopMid.setAttribute('stop-color', '#ff9f0a');
      retryGradient.appendChild(stopMid);
      var stopBottom = document.createElementNS(ns, 'stop');
      stopBottom.setAttribute('offset', '100%');
      stopBottom.setAttribute('stop-color', '#ff6f00');
      retryGradient.appendChild(stopBottom);
      defs.appendChild(retryGradient);
      overlay.appendChild(defs);

      // Cover the phone pixels in the supplied raster, then replace them with
      // the circular retry control from the reference design.
      var phoneArea = document.createElementNS(ns, 'circle');
      phoneArea.setAttribute('cx', '232');
      phoneArea.setAttribute('cy', '420');
      phoneArea.setAttribute('r', '100');
      phoneArea.setAttribute('fill', '#ffe9c8');
      overlay.appendChild(phoneArea);
      var glow = document.createElementNS(ns, 'circle');
      glow.setAttribute('cx', '232');
      glow.setAttribute('cy', '420');
      glow.setAttribute('r', '74');
      glow.setAttribute('fill', '#ff9f0a');
      glow.setAttribute('opacity', '0.3');
      overlay.appendChild(glow);
      var button = document.createElementNS(ns, 'circle');
      button.setAttribute('cx', '232');
      button.setAttribute('cy', '420');
      button.setAttribute('r', '68');
      button.setAttribute('fill', 'url(#lumiasRetryGradient)');
      button.setAttribute('stroke', '#ffffff');
      button.setAttribute('stroke-width', '3');
      overlay.appendChild(button);
      var label = document.createElementNS(ns, 'text');
      label.setAttribute('x', '232');
      label.setAttribute('y', '430');
      label.setAttribute('fill', '#ffffff');
      label.setAttribute('font-family', 'Arial, sans-serif');
      label.setAttribute('font-size', '28');
      label.setAttribute('font-weight', '800');
      label.setAttribute('text-anchor', 'middle');
      label.textContent = 'Dò';
      overlay.appendChild(label);
      var orbit = svg.querySelector('g.orbit');
      if (orbit) {
        svg.insertBefore(overlay, orbit);
      } else {
        svg.appendChild(overlay);
      }
    };
    window.__lumiasSetScanState('idle');
    true;
  })();
`;
type AddDeviceScanState = 'idle' | 'scanning' | 'notFound';
const scanStateScript = (state: AddDeviceScanState) => `window.__lumiasSetScanState && window.__lumiasSetScanState(${JSON.stringify(state)}); true;`;
const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);

// Kept for the empty-state variant used by older home layouts.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function EmptyAirflow({side}: {side: 'left' | 'right'}) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 1350,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [progress]);

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: side === 'left' ? [-10, 9] : [9, -10],
  });
  const opacity = progress.interpolate({
    inputRange: [0, 0.2, 0.8, 1],
    outputRange: [0.35, 1, 1, 0.35],
  });

  return (
    <Animated.View style={[styles.emptyAirflow, side === 'right' && styles.emptyAirflowRight, {opacity, transform: [{translateX}]}]}>
      <Text style={styles.emptyAirflowText}>≋</Text>
      <Text style={styles.emptyAirflowText}>≋</Text>
      <Text style={styles.emptyAirflowText}>≋</Text>
    </Animated.View>
  );
}

function RoomIllustration() {
  return (
    <View style={styles.roomIllustration}>
      <WebView
        accessibilityLabel="Animation luồng khí Lumias"
        allowFileAccess
        allowsInlineMediaPlayback
        automaticallyAdjustContentInsets={false}
        javaScriptEnabled
        injectedJavaScript={addDeviceReferenceScript}
        originWhitelist={['*']}
        scrollEnabled={false}
        source={{uri: directionalAirflowUri}}
        style={styles.airflowWebView}
      />
    </View>
  );
}

// Legacy SVG overlay retained for the non-WebView fallback.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function AirflowOverlay() {
  const paths = [
    {d: 'M 165 560 C 315 715 458 675 553 615 S 614 592 641 602', duration: 3900},
    {d: 'M 210 589 C 366 710 465 654 550 594 S 611 580 642 615', duration: 4200},
    {d: 'M 270 646 C 413 710 511 636 566 622 S 615 625 645 639', duration: 3600},
    {d: 'M 390 511 C 462 552 507 575 563 566 S 617 564 641 588', duration: 3800},
    {d: 'M 690 450 C 693 355 738 267 813 222 S 916 193 957 218', duration: 3900},
    {d: 'M 712 450 C 716 365 755 297 828 269 S 950 291 984 326', duration: 4100},
    {d: 'M 728 452 C 748 366 807 316 875 319 S 954 357 1005 367', duration: 4300},
    {d: 'M 667 451 C 661 393 624 354 576 350 S 494 365 446 389', duration: 3600},
    {d: 'M 1550 755 C 1418 785 1303 750 1220 681 S 1151 627 1127 620', duration: 4400},
    {d: 'M 1455 697 C 1330 725 1251 690 1190 647 S 1151 610 1128 601', duration: 4100},
    {d: 'M 1033 468 C 1027 376 1070 319 1160 305 S 1356 190 1513 244', duration: 4500},
    {d: 'M 1048 467 C 1066 382 1128 360 1209 346 S 1389 234 1530 290', duration: 4100},
    {d: 'M 1063 470 C 1091 398 1140 385 1227 367 S 1428 294 1558 338', duration: 4300},
  ];

  return (
    <Svg pointerEvents="none" style={styles.airflowOverlay} viewBox="0 0 1648 928" preserveAspectRatio="xMidYMid meet">
      <G fill="none" strokeLinecap="round" strokeLinejoin="round">
        <AnimatedEllipse cx="705" cy="723" rx="153" ry="48" stroke="#ffc16c" strokeWidth="3" opacity={0.45} />
        <AnimatedEllipse cx="1050" cy="731" rx="154" ry="48" stroke="#ffc16c" strokeWidth="3" opacity={0.45} />
        {paths.map((stream, index) => (
          <AirflowStream key={stream.d} {...stream} index={index} />
        ))}
      </G>
    </Svg>
  );
}

function AirflowStream({d, duration, index}: {d: string; duration: number; index: number}) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration,
        delay: (index * 470) % duration,
        easing: Easing.linear,
        useNativeDriver: false,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [duration, index, progress]);

  const dashOffset = progress.interpolate({inputRange: [0, 1], outputRange: [0, -1000]});
  const pulseOpacity = progress.interpolate({
    inputRange: [0, 0.12, 0.84, 1],
    outputRange: [0.18, 0.95, 0.95, 0.18],
  });

  return (
    <G>
      <Path d={d} stroke="#ffad52" strokeWidth={1.35} opacity={0.19} />
      <AnimatedPath d={d} stroke="#ff8b20" strokeWidth={13} strokeDasharray="92 241" strokeDashoffset={dashOffset} opacity={Animated.multiply(pulseOpacity, 0.5)} />
      <AnimatedPath d={d} stroke="#ffb454" strokeWidth={4.6} strokeDasharray="92 241" strokeDashoffset={dashOffset} opacity={pulseOpacity} />
      <AnimatedPath d={d} stroke="#fff2cf" strokeWidth={1.65} strokeDasharray="92 241" strokeDashoffset={dashOffset} opacity={pulseOpacity} />
    </G>
  );
}

function DeviceCard({device, uid, onNotice, onOpenControl}: {device: LumiasDevice; uid: string; onNotice: (message: string) => void; onOpenControl: () => void}) {
  const [pending, setPending] = useState(false);
  const active = device.power;
  const isAir = device.kind === 'air';
  const productImage = getDeviceImage(device.model, device.name);
  const fanDisplay = device.fanLevel === undefined
    ? '—'
    : typeof device.fanLevel === 'number'
      ? `Mức ${device.fanLevel}`
      : device.fanLevel;
  const metrics = [
    {
      icon: Leaf,
      label: 'PM1.0',
      value: device.pm1_0 === undefined ? '—' : String(device.pm1_0),
      unit: device.pm1_0 === undefined ? '' : 'µg/m³',
      fanBars: 0,
    },
    {
      icon: Fan,
      label: 'Chế độ quạt',
      value: fanDisplay,
      unit: '',
      fanBars: typeof device.fanLevel === 'number' ? device.fanLevel : 0,
    },
  ];

  const togglePower = async () => {
    if (!device.online) {
      onNotice('Thiết bị đang ngoại tuyến, chưa thể gửi lệnh.');
      return;
    }

    const nextPower = !active;
    setPending(true);
    try {
      await sendPowerCommand(uid, device.id, nextPower);
      onNotice('Đang chờ thiết bị xác nhận trạng thái nguồn…');
    } catch {
      onNotice('Không gửi được lệnh. Hãy kiểm tra kết nối Firebase và thiết bị.');
    } finally {
      setPending(false);
    }
  };

  return (
    <View style={styles.deviceCardShell}>
      <ImageBackground accessibilityLabel="Nền thẻ thiết bị" imageStyle={styles.deviceCardBackgroundImage} resizeMode="stretch" source={deviceCardBackground} style={styles.deviceCard}>
        <View style={styles.deviceImageStage}>
          <View style={styles.deviceImageHalo} />
          {productImage ? <Image accessibilityLabel={`${device.name} image`} resizeMode="contain" source={productImage} style={[styles.deviceProductImage, !active && styles.deviceIconOff]} /> : isAir ? <View style={styles.deviceAirGrid}><View style={styles.deviceAirDot} /></View> : <View style={styles.deviceDrop}><Text>💧</Text></View>}
        </View>
        <View style={styles.deviceCardContent}>
          <Text numberOfLines={1} style={styles.deviceTitle}>{device.name}</Text>
          <View style={styles.activeBadge}>
            <View style={[styles.activeDot, !active && styles.activeDotOff]} />
            <Text style={styles.activeText}>{active ? 'Đang hoạt động' : device.online ? 'Đang tắt' : 'Ngoại tuyến'}</Text>
          </View>
          <View style={styles.deviceMetricsRow}>
            {metrics.map(metricItem => {
              const MetricIcon = metricItem.icon;
              return (
                <View key={metricItem.label} style={styles.deviceMetricCard}>
                  <View style={styles.deviceMetricLabelRow}>
                    <MetricIcon color="#ff8119" size={17} strokeWidth={2.2} />
                    <Text style={styles.deviceMetricLabel}>{metricItem.label}</Text>
                  </View>
                  <View style={styles.deviceMetricValueRow}>
                    <Text style={styles.deviceMetricValue}>{metricItem.value}<Text style={styles.deviceMetricUnit}>{metricItem.unit}</Text></Text>
                    {metricItem.fanBars ? (
                      <View style={styles.fanBars}>
                        {[1, 2, 3].map(bar => <View key={bar} style={[styles.fanBar, {height: 5 + bar * 4}, bar <= metricItem.fanBars! ? styles.fanBarActive : styles.fanBarInactive]} />)}
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      </ImageBackground>
      <Pressable accessibilityLabel={`Mở điều khiển ${device.name}`} onPress={onOpenControl} style={styles.deviceCardTapTarget} />
      <Pressable disabled={pending} onPress={togglePower} style={[styles.powerButton, pending && styles.powerButtonPending]}>
        <Image accessibilityLabel="Nút nguồn" resizeMode="contain" source={powerButtonImage} style={styles.powerButtonImage} />
      </Pressable>
      <Pressable accessibilityLabel={`Mở điều khiển ${device.name}`} onPress={onOpenControl} style={styles.deviceCardArrow}>
        <ChevronRight color="#c76a1c" size={27} strokeWidth={2.2} />
      </Pressable>
    </View>
  );
}

function EmptyDeviceIllustration() {
  const floatProgress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(floatProgress, {
        toValue: 1,
        duration: 3400,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [floatProgress]);

  const translateY = floatProgress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, -8, 0],
  });
  const scale = floatProgress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 1.012, 1],
  });

  return (
    <View style={styles.emptyIllustration}>
      <Animated.Image
        accessibilityLabel="Animation hai thiết bị Lumias"
        resizeMode="contain"
        source={emptyDevicesImage}
        style={[styles.emptyDevicesImage, {transform: [{translateY}, {scale}]}]}
      />
    </View>
  );
}

function AddDeviceView({
  onBack,
  onScan,
  onHelp,
  onSearch,
  scanState,
  discoveryMessage,
  discoveredDevices,
  onSelectDevice,
}: {
  onBack: () => void;
  onScan: () => void;
  onHelp: () => void;
  onSearch: () => void;
  scanState: AddDeviceScanState;
  discoveryMessage: string;
  discoveredDevices: DiscoveredDevice[];
  onSelectDevice: (device: DiscoveredDevice) => void;
}) {
  const insets = useSafeAreaInsets();
  const webViewRef = useRef<WebView<{}>>(null);

  useEffect(() => {
    webViewRef.current?.injectJavaScript(scanStateScript(scanState));
  }, [scanState]);

  return (
    <View style={[styles.addDeviceRoot, {paddingBottom: insets.bottom, paddingTop: insets.top}]}>
      <WebView
        accessibilityLabel="Màn hình Lumias khám phá thiết bị"
        allowFileAccess
        allowsInlineMediaPlayback
        automaticallyAdjustContentInsets={false}
        javaScriptEnabled
        injectedJavaScript={addDeviceReferenceScript}
        onMessage={event => {
          switch (event.nativeEvent.data) {
            case 'back':
              onBack();
              break;
            case 'help':
              onHelp();
              break;
            case 'search':
              onSearch();
              break;
            case 'scan':
              onScan();
              break;
            default:
              break;
          }
        }}
        onLoadEnd={() => webViewRef.current?.injectJavaScript(scanStateScript(scanState))}
        originWhitelist={['*']}
        ref={webViewRef}
        scrollEnabled={false}
        source={{uri: addDeviceReferenceUri}}
        style={styles.addDeviceReferenceWebView}
      />
      {scanState === 'notFound' ? (
        <Pressable accessibilityLabel="Dò lại thiết bị" onPress={onScan} style={styles.addDeviceRetryHotspot} />
      ) : null}
      <Pressable accessibilityLabel="Quay lại" onPress={onBack} style={[styles.addDeviceHotspot, styles.addDeviceBackHotspot]} />
      <Pressable accessibilityLabel="Tìm kiếm thiết bị" onPress={onSearch} style={[styles.addDeviceHotspot, styles.addDeviceSearchHotspot]} />
      <Pressable accessibilityLabel="Trợ giúp thêm thiết bị" onPress={onHelp} style={[styles.addDeviceHotspot, styles.addDeviceHelpHotspot]} />
      <Pressable accessibilityLabel="Khám phá thiết bị lân cận" onPress={onScan} style={[styles.addDeviceHotspot, styles.addDeviceDiscoveryHotspot]} />
      <Pressable accessibilityLabel="Quét để thêm" onPress={onScan} style={[styles.addDeviceHotspot, styles.addDeviceScanHotspot]} />
      <Pressable
        accessibilityLabel="Tương tác màn thêm thiết bị"
        onPress={event => {
          const {locationX, locationY} = event.nativeEvent;
          if (locationX < 62 && locationY < 220) {
            onBack();
          } else if (locationX > 318 && locationY < 220) {
            onHelp();
          } else if (locationX > 270 && locationY < 220) {
            onSearch();
          } else {
            onScan();
          }
        }}
        style={styles.addDeviceInteractionLayer}
      />
      {(scanState === 'scanning' || discoveryMessage || discoveredDevices.length > 0) ? (
        <View pointerEvents="box-none" style={styles.discoveryStatusLayer}>
          {discoveryMessage ? <View style={styles.discoveryStatusCard}><Text style={styles.discoveryStatusText}>{discoveryMessage}</Text></View> : null}
          {discoveredDevices.length > 0 ? <View style={styles.discoveryResultsCard}>
            <Text style={styles.discoveryResultsTitle}>Thiết bị đã phát hiện</Text>
            {discoveredDevices.map(device => <Pressable key={device.key} onPress={() => onSelectDevice(device)} style={styles.discoveryResultRow}>
              <View style={styles.discoveryResultText}><Text style={styles.discoveryResultName}>{device.advertisedName}</Text><Text style={styles.discoveryResultMeta}>{device.transport === 'ble' ? 'Bluetooth BLE' : 'Wi‑Fi nội bộ · mDNS'}</Text></View>
              <ChevronRight color="#ff7b16" size={22} />
            </Pressable>)}
          </View> : null}
        </View>
      ) : null}
    </View>
  );
}

type HomeTab = 'home' | 'devices' | 'scenes' | 'stats' | 'profile';

function DeviceListView({
  devices,
  user,
  onBack,
  onOpenControl,
  onResetWifi,
  onNotice,
}: {
  devices: LumiasDevice[];
  user: User;
  onBack: () => void;
  onOpenControl: (deviceId: string) => void;
  onResetWifi: (deviceId: string) => void;
  onNotice: (message: string) => void;
}) {
  const [removingId, setRemovingId] = useState<string>();
  const [message, setMessage] = useState('');
  const remove = (device: LumiasDevice) => {
    Alert.alert(
      'Gỡ thiết bị?',
      `Gỡ ${device.name} khỏi danh sách thiết bị của tài khoản này?`,
      [
        {text: 'Hủy', style: 'cancel'},
        {text: 'Gỡ thiết bị', style: 'destructive', onPress: () => {
          setRemovingId(device.id);
          void removeDevice(device.id).then(() => {
            setMessage('Đã gỡ thiết bị khỏi tài khoản.');
            onNotice('Đã gỡ thiết bị khỏi tài khoản.');
          }).catch(error => {
            const errorMessage = error instanceof Error && /permission|unauthenticated/i.test(error.message)
              ? 'Bạn không có quyền gỡ thiết bị này.'
              : 'Không thể gỡ thiết bị. Hãy thử lại khi có mạng.';
            setMessage(errorMessage);
            onNotice(errorMessage);
          }).finally(() => setRemovingId(undefined));
        }},
      ],
    );
  };

  return (
    <View style={styles.deviceListRoot}>
      <View style={styles.deviceListHeader}>
        <Pressable accessibilityLabel="Quay lại trang chủ" onPress={onBack} style={styles.deviceListBack}>
          <Text style={styles.deviceListBackText}>‹</Text>
        </Pressable>
        <Text style={styles.deviceListTitle}>Thiết bị của tôi</Text>
        <View style={styles.deviceListHeaderSpacer} />
      </View>
      {message ? <Pressable onPress={() => setMessage('')} style={styles.deviceListMessage}><Text style={styles.deviceListMessageText}>{message}</Text></Pressable> : null}
      <ScrollView contentContainerStyle={styles.deviceListContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.deviceListSummary}>{devices.length} thiết bị trong tài khoản {user.displayName?.trim() || user.email || ''}</Text>
        {devices.length === 0 ? (
          <View style={styles.deviceListEmpty}><Text style={styles.deviceListEmptyTitle}>Chưa có thiết bị</Text><Text style={styles.deviceListEmptyText}>Các thiết bị được ghép nối sẽ xuất hiện ở đây.</Text></View>
        ) : devices.map(device => (
          <View key={device.id} style={styles.deviceListCard}>
            <View style={styles.deviceListCardMain}>
              <Image source={getDeviceImage(device.model, device.name)} resizeMode="contain" style={styles.deviceListImage} />
              <View style={styles.deviceListInfo}>
                <Text numberOfLines={1} style={styles.deviceListName}>{device.name}</Text>
                <Text style={styles.deviceListModel}>{device.model}</Text>
                <View style={styles.deviceListStatusRow}><View style={[styles.deviceListStatusDot, !device.online && styles.deviceListStatusDotOff]} /><Text style={styles.deviceListStatus}>{device.online ? 'Đang kết nối' : 'Ngoại tuyến'}</Text></View>
              </View>
            </View>
            <View style={styles.deviceListActions}>
              <Pressable onPress={() => onOpenControl(device.id)} style={styles.deviceListPrimary}><Text style={styles.deviceListPrimaryText}>Điều khiển</Text></Pressable>
              {device.role === 'owner' ? <Pressable onPress={() => onResetWifi(device.id)} style={styles.deviceListReset}><Text style={styles.deviceListResetText}>Đặt lại Wi‑Fi</Text></Pressable> : null}
              <Pressable disabled={removingId === device.id} onPress={() => remove(device)} style={styles.deviceListDanger}><Text style={styles.deviceListDangerText}>{removingId === device.id ? 'Đang gỡ…' : 'Gỡ thiết bị'}</Text></Pressable>
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function ManualDeviceLinkModal({
  visible,
  value,
  busy,
  onChange,
  onCancel,
  onSubmit,
}: {
  visible: boolean;
  value: string;
  busy: boolean;
  onChange: (value: string) => void;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onCancel}>
      <View style={styles.manualLinkOverlay}>
        <View style={styles.manualLinkCard}>
          <Text style={styles.manualLinkTitle}>Liên kết thiết bị</Text>
          <Text style={styles.manualLinkDescription}>Nhập Device ID đã có trong Firebase Realtime Database.</Text>
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            editable={!busy}
            onChangeText={onChange}
            placeholder="Ví dụ: bulma-max-001"
            placeholderTextColor="#aa9b93"
            style={styles.manualLinkInput}
            value={value}
          />
          <View style={styles.manualLinkActions}>
            <Pressable disabled={busy} onPress={onCancel} style={styles.manualLinkCancel}><Text style={styles.manualLinkCancelText}>Hủy</Text></Pressable>
            <Pressable disabled={busy || !value.trim()} onPress={onSubmit} style={[styles.manualLinkSubmit, (busy || !value.trim()) && styles.manualLinkSubmitDisabled]}><Text style={styles.manualLinkSubmitText}>{busy ? 'Đang liên kết…' : 'Liên kết'}</Text></Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function HomeScreen({user}: {user: User}) {
  const insets = useSafeAreaInsets();
  const [devices, setDevices] = useState<LumiasDevice[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(true);
  const [devicesError, setDevicesError] = useState(false);
  const [activeTab, setActiveTab] = useState<HomeTab>('home');
  const [selectedCategory, setSelectedCategory] = useState('Tất cả');
  const [notice, setNotice] = useState('');
  const [addDeviceOpen, setAddDeviceOpen] = useState(false);
  const [scanState, setScanState] = useState<AddDeviceScanState>('idle');
  const scanStopRef = useRef<(() => void) | null>(null);
  const [discoveredDevices, setDiscoveredDevices] = useState<DiscoveredDevice[]>([]);
  const [discoveryMessage, setDiscoveryMessage] = useState('');
  const [controlDeviceId, setControlDeviceId] = useState<string | null>(null);
  const [pendingControlId, setPendingControlId] = useState<string | null>(null);
  const [provisioningDevice, setProvisioningDevice] = useState<DiscoveredDevice | null>(null);
  const [resetWifiTargetId, setResetWifiTargetId] = useState<string | null>(null);
  const [manualLinkOpen, setManualLinkOpen] = useState(false);
  const [manualDeviceId, setManualDeviceId] = useState('');
  const [manualLinking, setManualLinking] = useState(false);
  const displayName = user.displayName?.trim() || user.email?.split('@')[0] || 'bạn';
  const shortName = displayName.split(' ').slice(-1)[0];
  const hasDevices = devices.length > 0;
  const airDevice = devices.find(device => device.kind === 'air');
  const pm1_0 = airDevice?.pm1_0 === undefined ? '—' : `${airDevice.pm1_0} µg/m³`;
  const temperature = airDevice?.temperature === undefined ? '—' : `${airDevice.temperature}°C`;

  const showNotice = (message: string) => {
    setNotice(message);
  };

  const clearScanTimeout = () => {
    scanStopRef.current?.();
    scanStopRef.current = null;
  };

  useEffect(() => clearScanTimeout, []);

  useEffect(() => {
    setDevicesLoading(true);
    setDevicesError(false);
    return subscribeToUserDevices(
      user.uid,
      nextDevices => {
        setDevices(nextDevices);
        setDevicesLoading(false);
      },
      () => {
        setDevices([]);
        setDevicesLoading(false);
        setDevicesError(true);
      },
    );
  }, [user.uid]);

  useEffect(() => {
    if (pendingControlId && devices.some(device => device.id === pendingControlId)) {
      setControlDeviceId(pendingControlId);
      setPendingControlId(null);
    }
    if (controlDeviceId && !devices.some(device => device.id === controlDeviceId)) {
      setControlDeviceId(null);
    }
  }, [controlDeviceId, devices, pendingControlId]);

  const openAddDevice = () => {
    clearScanTimeout();
    setScanState('idle');
    setDiscoveredDevices([]);
    setDiscoveryMessage('');
    setAddDeviceOpen(true);
  };

  const startNearbyScan = () => {
    clearScanTimeout();
    setScanState('scanning');
    setDiscoveredDevices([]);
    setDiscoveryMessage('Đang kiểm tra Bluetooth và quyền truy cập mạng…');
    void discoverNearbyDevices(
      device => setDiscoveredDevices(previous => previous.some(item => item.key === device.key) ? previous : [...previous, device]),
      (status: DiscoveryStatus) => {
        setDiscoveryMessage(status.message);
        if ((status.state === 'unsupported' || status.state === 'permission-denied') && !discoveredDevices.length) setScanState('notFound');
      },
    ).then(stop => { scanStopRef.current = stop; });
  };

  const selectDiscoveredDevice = (device: DiscoveredDevice) => {
    clearScanTimeout();
    if (!device.provisioningAvailable) {
      Alert.alert('Không thể cấu hình thiết bị', 'Thiết bị này chưa quảng bá giao thức provisioning BLE Lumias.');
      return;
    }
    setProvisioningDevice(device);
  };

  const submitManualLink = async () => {
    const deviceId = manualDeviceId.trim();
    if (!deviceId || manualLinking) return;
    setManualLinking(true);
    try {
      await linkDeviceToUser(user.uid, deviceId);
      setManualLinkOpen(false);
      setManualDeviceId('');
      showNotice('Đã liên kết thiết bị từ Firebase Realtime Database.');
    } catch (error) {
      const message = error instanceof Error && error.message === 'DEVICE_NOT_FOUND'
        ? 'Không tìm thấy Device ID trong Firebase.'
        : error instanceof Error && error.message === 'DEVICE_ALREADY_CLAIMED'
          ? 'Thiết bị đã được tài khoản khác liên kết.'
          : error instanceof Error && error.message === 'PAIRING_REQUIRED'
            ? 'Hãy ở gần thiết bị và ghép nối bằng Bluetooth trước khi liên kết.'
            : 'Không thể liên kết thiết bị. Hãy kiểm tra quyền Firebase.';
      showNotice(message);
    } finally {
      setManualLinking(false);
    }
  };

  const controlDevice = controlDeviceId ? devices.find(device => device.id === controlDeviceId) : undefined;

  if (controlDevice) {
    return <BulmaMaxControlScreen device={controlDevice} onBack={() => setControlDeviceId(null)} user={user} />;
  }

  if (provisioningDevice) {
    return <DeviceProvisioningScreen
      user={user}
      device={provisioningDevice}
      resetExisting={Boolean(resetWifiTargetId)}
      expectedDeviceId={resetWifiTargetId || undefined}
      onBack={() => { setProvisioningDevice(null); setResetWifiTargetId(null); }}
      onComplete={deviceId => {
        setProvisioningDevice(null);
        setResetWifiTargetId(null);
        setAddDeviceOpen(false);
        setActiveTab('home');
        if (devices.some(item => item.id === deviceId)) setControlDeviceId(deviceId);
        else setPendingControlId(deviceId);
      }}
    />;
  }

  if (activeTab === 'devices') {
    return <DeviceListView devices={devices} user={user} onBack={() => setActiveTab('home')} onOpenControl={deviceId => { setControlDeviceId(deviceId); setActiveTab('home'); }} onResetWifi={deviceId => { setResetWifiTargetId(deviceId); setActiveTab('home'); setDiscoveredDevices([]); setDiscoveryMessage(''); setAddDeviceOpen(true); startNearbyScan(); }} onNotice={showNotice} />;
  }

  if (addDeviceOpen) {
    return (
      <View style={styles.homeRoot}>
        <AddDeviceView
          onBack={() => {
            clearScanTimeout();
            setScanState('idle');
            setAddDeviceOpen(false);
          }}
          onHelp={() => Alert.alert('Trợ giúp thêm thiết bị', 'Đặt điện thoại gần thiết bị Lumias rồi bấm Quét để thêm. Hệ thống sẽ dò tối đa 30 giây.')}
          onScan={startNearbyScan}
          onSearch={() => setManualLinkOpen(true)}
          scanState={scanState}
          discoveryMessage={discoveryMessage}
          discoveredDevices={discoveredDevices}
          onSelectDevice={selectDiscoveredDevice}
        />
        <ManualDeviceLinkModal
          busy={manualLinking}
          onCancel={() => { if (!manualLinking) setManualLinkOpen(false); }}
          onChange={setManualDeviceId}
          onSubmit={() => { void submitManualLink(); }}
          value={manualDeviceId}
          visible={manualLinkOpen}
        />
      </View>
    );
  }

  return (
    <View style={styles.homeRoot}>
      <ScrollView
        style={styles.homeScroll}
        contentContainerStyle={[styles.homeContent, {paddingTop: insets.top + 10}]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.homeHeader}>
          <View style={styles.greetingRow}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{shortName.slice(0, 1).toUpperCase()}</Text></View>
            <View>
              <Text style={styles.greeting}>Xin chào, {displayName}</Text>
            </View>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              accessibilityLabel="Thông báo"
              onPress={() => showNotice('Bạn chưa có thông báo mới.')}
              style={styles.roundAction}>
              <Text style={styles.roundActionText}>♧</Text>
            </Pressable>
            <Pressable
              accessibilityLabel="Thêm thiết bị"
              onPress={openAddDevice}
              style={styles.roundActionOrange}>
              <Text style={styles.plusText}>+</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.brandHomeRow}>
          <StaticEmblem size={44} />
          <View>
            <Wordmark width={142} />
            <Text style={styles.brandTagline}>Smart Living, Better Life</Text>
          </View>
        </View>

        <Pressable
          accessibilityLabel="Chọn nhà"
          onPress={() => showNotice('Bạn đang xem Nhà của tôi.')}
          style={styles.homeSelectorRow}>
          <Text style={styles.homeSelector}>Nhà của tôi</Text>
          <Text style={styles.selectorArrow}>⌄</Text>
        </Pressable>

        {notice ? (
          <Pressable onPress={() => setNotice('')} style={styles.noticeBanner}>
            <Text style={styles.noticeText}>{notice}</Text>
          </Pressable>
        ) : null}

        <View style={styles.heroCard}>
          <RoomIllustration />
          <View style={styles.heroCopy}>
            <Text style={styles.heroTitle}>Không gian sống thông minh{ '\n' }cùng Lumias</Text>
            <Text style={styles.heroSub}>Sống tiện nghi • Trong lành • Hiện đại</Text>
          </View>
          <Pressable
            accessibilityLabel="Điều khiển thiết bị ngay"
            onPress={() => showNotice('Hãy chọn một thiết bị để mở bảng điều khiển.')}
            style={styles.controlNow}>
            <Text style={styles.controlNowText}>Điều khiển ngay  ▸</Text>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryRow}>
          {[
            ['Tất cả', '▦'],
            ['Phòng khách', '▰'],
            ['Phòng ngủ', '▰'],
            ['Tiết kiệm', '⌁'],
            ['Kịch bản', '♫'],
          ].map(([label, icon]) => (
            <Pressable
              key={label}
              onPress={() => {
                setSelectedCategory(label);
                showNotice(`Đã chọn khu vực ${label}.`);
              }}
              style={selectedCategory === label ? styles.categoryActive : styles.category}>
              <Text style={selectedCategory === label ? styles.categoryActiveText : styles.categoryText}>
                {icon}  {label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}><View style={styles.sectionBar} /><Text style={styles.sectionTitle}>Thiết bị của tôi</Text></View>
          <Pressable
            accessibilityLabel="Mở danh sách thiết bị"
            onPress={() => {
              setActiveTab('devices');
              showNotice('Đã mở mục Thiết bị.');
            }}>
            <Text style={styles.deviceCount}>{devicesLoading ? 'Đang tải thiết bị…' : `${devices.length} thiết bị  ›`}</Text>
          </Pressable>
        </View>

        {devicesLoading ? (
          <View style={styles.stateCard}><Text style={styles.stateText}>Đang đồng bộ thiết bị từ Firebase…</Text></View>
        ) : devicesError ? (
          <View style={styles.stateCard}><Text style={styles.stateText}>Không thể tải danh sách thiết bị từ Firebase.</Text></View>
        ) : hasDevices ? (
          <View>
            <View style={styles.deviceCardsRow}>
              {devices.map(device => <DeviceCard key={device.id} device={device} onNotice={showNotice} onOpenControl={() => setTimeout(() => setControlDeviceId(device.id), 160)} uid={user.uid} />)}
            </View>
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <EmptyDeviceIllustration />
            <Text style={styles.emptyTitle}>Chưa có thiết bị nào được thêm</Text>
            <Text style={styles.emptySub}>Hãy kết nối thiết bị thông minh Lumias để bắt đầu trải nghiệm{ '\n' }không gian sống tiện nghi</Text>
            <Pressable
              onPress={openAddDevice}
              style={styles.addDeviceButton}>
              <Text style={styles.addDeviceText}>＋  Thêm thiết bị ngay</Text>
            </Pressable>
          </View>
        )}

        {hasDevices ? (
          <View style={styles.environmentSection}>
            <View style={styles.sectionTitleRow}><View style={styles.sectionBar} /><Text style={styles.sectionTitle}>Môi trường sống</Text></View>
            <View style={styles.environmentCard}>
              <View style={styles.environmentItem}><Text style={styles.environmentLabel}>Chất lượng không khí</Text><Text style={styles.gaugeArc}>◜</Text><Text style={styles.gaugeGood}>{airDevice?.pm1_0 === undefined ? '—' : 'Tốt'}</Text><Text style={styles.gaugeValue}>{pm1_0}</Text></View>
              <View style={styles.environmentItem}><Text style={styles.environmentLabel}>Nhiệt độ</Text><Thermometer color="#ef7e2e" size={21} strokeWidth={2} /><Text style={styles.gaugeValue}>{temperature}</Text></View>
              <View style={styles.environmentItem}><Text style={styles.environmentLabel}>Mức quạt</Text><Fan color="#ef7e2e" size={21} strokeWidth={2} /><Text style={styles.gaugeValue}>{airDevice?.fanLevel ?? '—'}</Text></View>
              <View style={styles.environmentItem}><Text style={styles.environmentLabel}>PM1.0</Text><Leaf color="#ef7e2e" size={21} strokeWidth={2} /><Text style={styles.gaugeValue}>{pm1_0}</Text></View>
            </View>
          </View>
        ) : null}
      </ScrollView>
      <View style={[styles.bottomNavigation, {marginBottom: insets.bottom + 8}]}>
        {[
          ['home', '⌂', 'Trang chủ'],
          ['devices', '▦', 'Thiết bị'],
          ['scenes', '⟳', 'Kịch bản'],
          ['stats', '▮▮', 'Thống kê'],
          ['profile', '●', 'Cá nhân'],
        ].map(([key, icon, label]) => (
          <Pressable
            key={key}
            accessibilityLabel={label}
            onPress={() => {
              const tab = key as HomeTab;
              setActiveTab(tab);
              showNotice(tab === 'home' ? 'Đã về Trang chủ.' : `Đã mở mục ${label}.`);
            }}
            style={activeTab === key ? styles.bottomActive : styles.bottomItem}>
            <Text style={activeTab === key ? styles.bottomActiveIcon : styles.bottomIcon}>{icon}</Text>
            <Text style={activeTab === key ? styles.bottomActiveText : styles.bottomText}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <ManualDeviceLinkModal
        busy={manualLinking}
        onCancel={() => { if (!manualLinking) setManualLinkOpen(false); }}
        onChange={setManualDeviceId}
        onSubmit={() => { void submitManualLink(); }}
        value={manualDeviceId}
        visible={manualLinkOpen}
      />
    </View>
  );
}

const styles = StyleSheet.create({
homeRoot: {
    backgroundColor: '#fff8f2',
    flex: 1,
  },
  deviceListRoot: {backgroundColor: '#fff8f2', flex: 1},
  deviceListHeader: {alignItems: 'center', flexDirection: 'row', paddingHorizontal: 14, paddingTop: 18, paddingBottom: 10},
  deviceListBack: {alignItems: 'center', height: 46, justifyContent: 'center', width: 46},
  deviceListBackText: {color: '#241912', fontSize: 42, fontWeight: '300', lineHeight: 42},
  deviceListTitle: {color: '#161311', flex: 1, fontSize: 22, fontWeight: '900', textAlign: 'center'},
  deviceListHeaderSpacer: {width: 46},
  deviceListMessage: {backgroundColor: '#fff0e3', borderColor: '#ffc59d', borderRadius: 14, borderWidth: 1, marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 12, paddingVertical: 8},
  deviceListMessageText: {color: '#ad531f', fontSize: 12, fontWeight: '700', textAlign: 'center'},
  deviceListContent: {paddingHorizontal: 16, paddingBottom: 30},
  deviceListSummary: {color: '#765f53', fontSize: 13, marginBottom: 12, textAlign: 'center'},
  deviceListEmpty: {alignItems: 'center', backgroundColor: '#fffdfb', borderColor: '#f3cfb4', borderRadius: 20, borderWidth: 1, marginTop: 20, padding: 24},
  deviceListEmptyTitle: {color: '#271810', fontSize: 18, fontWeight: '800'},
  deviceListEmptyText: {color: '#75675f', fontSize: 14, marginTop: 7, textAlign: 'center'},
  deviceListCard: {backgroundColor: '#fffdfb', borderColor: '#f3c49f', borderRadius: 22, borderWidth: 1, marginBottom: 12, padding: 14},
  deviceListCardMain: {alignItems: 'center', flexDirection: 'row'},
  deviceListImage: {height: 82, width: 70},
  deviceListInfo: {flex: 1, marginLeft: 12},
  deviceListName: {color: '#171312', fontSize: 17, fontWeight: '900'},
  deviceListModel: {color: '#766b64', fontSize: 12, marginTop: 3},
  deviceListStatusRow: {alignItems: 'center', flexDirection: 'row', marginTop: 9},
  deviceListStatusDot: {backgroundColor: '#2eaf58', borderRadius: 5, height: 10, marginRight: 6, width: 10},
  deviceListStatusDotOff: {backgroundColor: '#aaa09a'},
  deviceListStatus: {color: '#4e514f', fontSize: 12},
  deviceListActions: {borderTopColor: '#f0ded2', borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 9, marginTop: 12, paddingTop: 11},
  deviceListPrimary: {backgroundColor: '#ff7b16', borderRadius: 14, flex: 1, paddingVertical: 10},
  deviceListPrimaryText: {color: '#fff', fontSize: 13, fontWeight: '800', textAlign: 'center'},
  deviceListReset: {borderColor: '#efc09e', borderRadius: 14, borderWidth: 1, flex: 1, paddingVertical: 10},
  deviceListResetText: {color: '#a95726', fontSize: 12, fontWeight: '800', textAlign: 'center'},
  deviceListDanger: {borderColor: '#e9a681', borderRadius: 14, borderWidth: 1, flex: 1, paddingVertical: 10},
  deviceListDangerText: {color: '#b14d27', fontSize: 13, fontWeight: '800', textAlign: 'center'},
  manualLinkOverlay: {alignItems: 'center', backgroundColor: 'rgba(24, 16, 12, 0.44)', flex: 1, justifyContent: 'center', padding: 22},
  manualLinkCard: {backgroundColor: '#fffaf7', borderRadius: 24, padding: 22, width: '100%'},
  manualLinkTitle: {color: '#211612', fontSize: 22, fontWeight: '900'},
  manualLinkDescription: {color: '#6f625b', fontSize: 14, lineHeight: 20, marginTop: 8},
  manualLinkInput: {borderColor: '#efad7b', borderRadius: 14, borderWidth: 1, color: '#241812', fontSize: 16, marginTop: 18, paddingHorizontal: 14, paddingVertical: 12},
  manualLinkActions: {flexDirection: 'row', gap: 10, justifyContent: 'flex-end', marginTop: 18},
  manualLinkCancel: {borderColor: '#efad7b', borderRadius: 14, borderWidth: 1, paddingHorizontal: 18, paddingVertical: 11},
  manualLinkCancelText: {color: '#a4552b', fontSize: 14, fontWeight: '800'},
  manualLinkSubmit: {backgroundColor: '#ff7b16', borderRadius: 14, paddingHorizontal: 18, paddingVertical: 11},
  manualLinkSubmitDisabled: {opacity: 0.45},
  manualLinkSubmitText: {color: '#fff', fontSize: 14, fontWeight: '800'},
  addDeviceRoot: {
    backgroundColor: '#fef8f5',
    flex: 1,
  },
  addDeviceReferenceWebView: {
    backgroundColor: '#fef8f5',
    flex: 1,
  },
  addDeviceHotspot: {
    backgroundColor: 'transparent',
    elevation: 10,
    position: 'absolute',
    zIndex: 10,
  },
  addDeviceInteractionLayer: {
    backgroundColor: 'transparent',
    bottom: 0,
    elevation: 20,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 20,
  },
  discoveryStatusLayer: {
    alignItems: 'center',
    bottom: 22,
    left: 18,
    position: 'absolute',
    right: 18,
    zIndex: 30,
  },
  discoveryStatusCard: {
    backgroundColor: '#fffdfb',
    borderColor: '#ffd9bd',
    borderRadius: 16,
    borderWidth: 1,
    elevation: 5,
    marginBottom: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    shadowColor: '#d98a45',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    width: '100%',
  },
  discoveryStatusText: {
    color: '#5a4e47',
    fontSize: 13,
    textAlign: 'center',
  },
  discoveryResultsCard: {
    backgroundColor: '#fffdfb',
    borderColor: '#ffc995',
    borderRadius: 18,
    borderWidth: 1,
    elevation: 7,
    maxHeight: 190,
    padding: 12,
    shadowColor: '#d98a45',
    shadowOpacity: 0.22,
    shadowRadius: 14,
    width: '100%',
  },
  discoveryResultsTitle: {
    color: '#19110d',
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 5,
  },
  discoveryResultRow: {
    alignItems: 'center',
    borderTopColor: '#f2dfd2',
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    minHeight: 48,
    paddingVertical: 5,
  },
  discoveryResultText: {flex: 1},
  discoveryResultName: {color: '#261a14', fontSize: 14, fontWeight: '700'},
  discoveryResultMeta: {color: '#75675f', fontSize: 12, marginTop: 2},
  addDeviceBackHotspot: {
    height: '100%',
    left: '0%',
    top: '0%',
    width: '15%',
  },
  addDeviceSearchHotspot: {
    height: 320,
    right: '14%',
    top: '0%',
    width: '18%',
  },
  addDeviceHelpHotspot: {
    height: 320,
    right: '1%',
    top: '0%',
    width: '15%',
  },
  addDeviceDiscoveryHotspot: {
    height: '60%',
    left: '4%',
    right: '4%',
    top: '15%',
  },
  addDeviceScanHotspot: {
    height: '19%',
    left: '4%',
    right: '4%',
    top: '76%',
  },
  addDeviceRetryHotspot: {
    backgroundColor: 'transparent',
    height: '18%',
    left: '31%',
    position: 'absolute',
    top: '40%',
    width: '38%',
  },
  addDeviceContent: {
    paddingBottom: 28,
    paddingHorizontal: 22,
  },
  addDeviceTopBrand: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 7,
    justifyContent: 'center',
    marginBottom: 18,
  },
  addDeviceHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  addDeviceHeaderTitle: {
    color: '#100d0c',
    fontSize: 25,
    fontWeight: '900',
  },
  addDeviceHeaderActions: {
    flexDirection: 'row',
    gap: 5,
  },
  addDeviceHeaderButton: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    width: 42,
  },
  addDeviceBack: {
    color: '#120c0a',
    fontSize: 46,
    fontWeight: '300',
    lineHeight: 44,
  },
  addDeviceSearch: {
    color: '#120c0a',
    fontSize: 40,
    lineHeight: 42,
  },
  addDeviceHelp: {
    borderColor: '#120c0a',
    borderRadius: 20,
    borderWidth: 2.5,
    color: '#120c0a',
    fontSize: 24,
    fontWeight: '800',
    height: 40,
    lineHeight: 35,
    textAlign: 'center',
    width: 40,
  },
  addDiscoveryCard: {
    alignItems: 'center',
    backgroundColor: '#fffdfb',
    borderColor: '#fff',
    borderRadius: 28,
    borderWidth: 1,
    elevation: 3,
    minHeight: 465,
    overflow: 'hidden',
    paddingHorizontal: 18,
    paddingTop: 25,
    shadowColor: '#efb98e',
    shadowOpacity: 0.16,
    shadowRadius: 16,
  },
  addDiscoveryIcon: {
    alignItems: 'center',
    backgroundColor: '#fff0df',
    borderRadius: 21,
    elevation: 2,
    height: 62,
    justifyContent: 'center',
    width: 62,
  },
  addDiscoveryIconText: {
    color: '#ff7b16',
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: -5,
  },
  addDiscoveryTitle: {
    color: '#110b09',
    fontSize: 25,
    fontWeight: '900',
    marginTop: 22,
    textAlign: 'center',
  },
  addDiscoverySub: {
    color: '#596067',
    fontSize: 17,
    marginTop: 5,
    textAlign: 'center',
  },
  addPhoneGlow: {
    backgroundColor: '#fff0dc',
    borderRadius: 140,
    height: 280,
    position: 'absolute',
    top: 175,
    width: 280,
  },
  addPhoneMock: {
    alignItems: 'center',
    backgroundColor: '#fffdfd',
    borderColor: '#d9874a',
    borderRadius: 24,
    borderWidth: 2,
    elevation: 5,
    height: 235,
    justifyContent: 'center',
    marginTop: 28,
    overflow: 'hidden',
    shadowColor: '#ed984f',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    width: 122,
    zIndex: 2,
  },
  addPhoneSpeaker: {
    backgroundColor: '#1a100d',
    borderRadius: 10,
    height: 8,
    position: 'absolute',
    top: 10,
    width: 42,
  },
  addPhoneWave: {
    backgroundColor: '#ffe2b8',
    borderRadius: 80,
    bottom: -60,
    height: 105,
    position: 'absolute',
    transform: [{rotate: '-8deg'}],
    width: 190,
  },
  addDiscoveryHint: {
    color: '#596067',
    fontSize: 16,
    marginTop: 25,
    textAlign: 'center',
    zIndex: 3,
  },
  addScanCard: {
    alignItems: 'center',
    backgroundColor: '#fffdfb',
    borderColor: '#fff',
    borderRadius: 26,
    borderWidth: 1,
    elevation: 3,
    flexDirection: 'row',
    marginTop: 20,
    minHeight: 104,
    paddingHorizontal: 22,
    shadowColor: '#efb98e',
    shadowOpacity: 0.14,
    shadowRadius: 14,
  },
  addScanIcon: {
    alignItems: 'center',
    backgroundColor: '#fff0df',
    borderRadius: 20,
    height: 58,
    justifyContent: 'center',
    width: 58,
  },
  addScanIconText: {
    color: '#ff7b16',
    fontSize: 42,
    lineHeight: 45,
  },
  addScanTitle: {
    color: '#120c0a',
    flex: 1,
    fontSize: 22,
    fontWeight: '900',
    marginLeft: 18,
  },
  addScanArrow: {
    alignItems: 'center',
    backgroundColor: '#ff7b16',
    borderRadius: 24,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  addScanArrowText: {
    color: '#fff',
    fontSize: 39,
    fontWeight: '300',
    lineHeight: 40,
    marginTop: -4,
  },
  homeScroll: {
    flex: 1,
  },
  homeContent: {
    paddingBottom: 10,
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  homeHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  greetingRow: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  avatar: {
    alignItems: 'center',
    backgroundColor: '#d9e2e7',
    borderColor: '#fff',
    borderRadius: 19,
    borderWidth: 2,
    height: 38,
    justifyContent: 'center',
    marginRight: 9,
    width: 38,
  },
  avatarText: {
    color: '#3b5566',
    fontSize: 16,
    fontWeight: '800',
  },
  greeting: {
    color: '#12253a',
    fontSize: 12,
    fontWeight: '800',
  },
  headerActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 9,
  },
  roundAction: {
    alignItems: 'center',
    backgroundColor: '#fff4eb',
    borderColor: '#ffd7b8',
    borderRadius: 24,
    borderWidth: 1,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  roundActionText: {
    color: '#f26b18',
    fontSize: 18,
  },
  roundActionOrange: {
    alignItems: 'center',
    backgroundColor: '#ff7813',
    borderRadius: 24,
    elevation: 4,
    height: 46,
    justifyContent: 'center',
    shadowColor: '#e86a14',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    width: 46,
  },
  plusText: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '300',
    lineHeight: 33,
  },
  brandHomeRow: {
    alignItems: 'center',
    flexDirection: 'row',
    marginTop: 7,
  },
  brandTagline: {
    color: '#62666a',
    fontSize: 11,
    marginTop: 2,
  },
  homeSelectorRow: {
    alignItems: 'center',
    alignSelf: 'flex-end',
    borderColor: '#ffb17b',
    borderRadius: 22,
    borderWidth: 1.5,
    flexDirection: 'row',
    marginTop: -16,
    paddingHorizontal: 16,
    paddingVertical: 5,
  },
  homeSelector: {
    color: '#b7521e',
    fontSize: 13,
    fontWeight: '700',
  },
  selectorArrow: {
    color: '#d36825',
    fontSize: 18,
    marginLeft: 8,
    marginTop: -5,
  },
  heroCard: {
    backgroundColor: '#fff4e9',
    borderColor: '#ffd7b9',
    borderRadius: 24,
    borderWidth: 1.5,
    elevation: 2,
    marginTop: 6,
    minHeight: 196,
    overflow: 'hidden',
    padding: 10,
    shadowColor: '#ef9a5e',
    shadowOpacity: 0.12,
    shadowRadius: 9,
  },
  roomIllustration: {
    aspectRatio: 1672 / 941,
    backgroundColor: '#ead9cb',
    borderRadius: 17,
    overflow: 'hidden',
    position: 'relative',
  },
  roomHeroImage: {
    height: '100%',
    width: '100%',
  },
  airflowWebView: {
    backgroundColor: 'transparent',
    flex: 1,
  },
  airflowOverlay: {
    bottom: 0,
    height: '100%',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    width: '100%',
  },
  roomAirGlowLeft: {
    backgroundColor: '#ffbb7b',
    borderRadius: 42,
    bottom: 22,
    height: 8,
    left: 79,
    opacity: 0.8,
    position: 'absolute',
    transform: [{rotate: '-12deg'}],
    width: 116,
  },
  roomAirGlowRight: {
    backgroundColor: '#ffbb7b',
    borderRadius: 42,
    bottom: 46,
    height: 8,
    opacity: 0.7,
    position: 'absolute',
    right: 45,
    transform: [{rotate: '16deg'}],
    width: 100,
  },
  roomDeviceLeft: {
    backgroundColor: '#f1f1ed',
    borderColor: '#d7d4cc',
    borderRadius: 13,
    borderWidth: 1,
    bottom: 20,
    height: 68,
    left: '42%',
    position: 'absolute',
    width: 42,
  },
  roomDeviceFace: {
    alignItems: 'center',
    backgroundColor: '#dadbd6',
    borderRadius: 12,
    height: 22,
    justifyContent: 'center',
    margin: 9,
    width: 22,
  },
  roomDeviceDot: {
    color: '#4d4f4c',
    fontSize: 17,
    lineHeight: 15,
  },
  roomDeviceRight: {
    backgroundColor: '#f4f1e9',
    borderColor: '#d7d4cc',
    borderRadius: 6,
    borderWidth: 1,
    bottom: 20,
    height: 68,
    position: 'absolute',
    right: '22%',
    width: 36,
  },
  roomDeviceWater: {
    backgroundColor: '#8da8b0',
    borderRadius: 2,
    bottom: 7,
    height: 14,
    left: 5,
    opacity: 0.62,
    position: 'absolute',
    right: 5,
  },
  pmBadge: {
    alignItems: 'center',
    backgroundColor: '#fffaf6',
    borderColor: '#f6c19c',
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    left: 22,
    paddingHorizontal: 8,
    paddingVertical: 4,
    position: 'absolute',
    top: 45,
  },
  humidityBadge: {
    alignItems: 'center',
    backgroundColor: '#fffaf6',
    borderColor: '#f6c19c',
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingVertical: 4,
    position: 'absolute',
    right: 18,
    top: 70,
  },
  badgeLeaf: {
    color: '#ef7d28',
    fontSize: 14,
    marginRight: 4,
  },
  badgeDrop: {
    color: '#f26b18',
    fontSize: 14,
    marginRight: 4,
  },
  badgeText: {
    color: '#252a2e',
    fontSize: 10,
  },
  heroCopy: {
    marginLeft: 18,
    marginTop: 4,
    paddingRight: 125,
  },
  heroTitle: {
    color: '#111315',
    fontSize: 14,
    fontWeight: '900',
    lineHeight: 17,
  },
  heroSub: {
    color: '#4f555a',
    fontSize: 10,
    marginTop: 4,
  },
  controlNow: {
    alignSelf: 'flex-end',
    backgroundColor: '#ff7917',
    borderRadius: 22,
    bottom: 9,
    elevation: 3,
    paddingHorizontal: 12,
    paddingVertical: 8,
    position: 'absolute',
    right: 18,
  },
  controlNowText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
  },
  categoryRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
    overflow: 'hidden',
  },
  category: {
    borderColor: '#f0bd99',
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  categoryActive: {
    backgroundColor: '#ff7b16',
    borderRadius: 22,
    elevation: 2,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  categoryActiveText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
  },
  categoryText: {
    color: '#9e502b',
    fontSize: 12,
    fontWeight: '600',
  },
  sectionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 13,
  },
  sectionTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  sectionBar: {
    backgroundColor: '#ff7818',
    borderRadius: 3,
    height: 25,
    marginRight: 9,
    width: 5,
  },
  sectionTitle: {
    color: '#121518',
    fontSize: 17,
    fontWeight: '900',
  },
  deviceCount: {
    color: '#e56b25',
    fontSize: 13,
  },
  deviceCardsRow: {
    flexDirection: 'column',
    gap: 12,
    marginTop: 11,
  },
  deviceCardShell: {
    minHeight: 172,
    position: 'relative',
  },
  deviceCard: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
    borderRadius: 24,
    minHeight: 172,
    overflow: 'hidden',
    padding: 13,
    position: 'relative',
  },
  deviceCardTapTarget: {
    ...StyleSheet.absoluteFill,
    zIndex: 1,
  },
  deviceCardBackgroundImage: {
    borderRadius: 24,
  },
  deviceImageStage: {
    alignItems: 'center',
    bottom: 7,
    height: 152,
    justifyContent: 'flex-end',
    left: 5,
    position: 'absolute',
    width: 116,
  },
  deviceImageHalo: {
    backgroundColor: '#fffaf0',
    borderColor: '#ffd18d',
    borderRadius: 70,
    borderWidth: 1,
    bottom: 0,
    height: 34,
    position: 'absolute',
    width: 108,
  },
  deviceCardContent: {
    marginLeft: 116,
    paddingRight: 24,
  },
  deviceTitle: {
    color: '#101316',
    fontSize: 18,
    fontWeight: '900',
  },
  activeBadge: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#e3f4e3',
    borderRadius: 16,
    flexDirection: 'row',
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  activeDot: {
    backgroundColor: '#32aa5a',
    borderRadius: 5,
    height: 10,
    marginRight: 6,
    width: 10,
  },
  activeDotOff: {
    backgroundColor: '#b8aaa0',
  },
  activeText: {
    color: '#2c8c4c',
    fontSize: 12,
    fontWeight: '700',
  },
  deviceMetricsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 12,
  },
  deviceMetricCard: {
    backgroundColor: '#fffaf4',
    borderRadius: 14,
    flex: 1,
    minHeight: 54,
    paddingHorizontal: 7,
    paddingVertical: 7,
  },
  deviceMetricLabelRow: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  deviceMetricIcon: {
    color: '#ff8119',
    fontSize: 16,
    fontWeight: '800',
    marginRight: 3,
  },
  deviceMetricLabel: {
    color: '#55585a',
    fontSize: 10,
  },
  deviceMetricValue: {
    color: '#17191a',
    fontSize: 17,
    fontWeight: '900',
    marginTop: 2,
  },
  deviceMetricValueRow: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  deviceMetricUnit: {
    color: '#45484a',
    fontSize: 9,
    fontWeight: '600',
  },
  fanBars: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    gap: 3,
    height: 20,
    marginLeft: 4,
  },
  fanBar: {
    borderRadius: 2,
    width: 5,
  },
  fanBarActive: {
    backgroundColor: '#ff8119',
  },
  fanBarInactive: {
    backgroundColor: '#ffd1a0',
  },
  deviceProductImage: {
    height: 145,
    width: 104,
  },
  deviceIconOff: {
    opacity: 0.55,
  },
  deviceAirGrid: {
    alignItems: 'center',
    backgroundColor: '#d5d5ce',
    borderRadius: 9,
    height: 23,
    justifyContent: 'center',
    width: 23,
  },
  deviceAirDot: {
    backgroundColor: '#535450',
    borderRadius: 4,
    height: 7,
    width: 7,
  },
  deviceDrop: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  powerButton: {
    alignItems: 'center',
    backgroundColor: 'transparent',
    height: 56,
    justifyContent: 'center',
    position: 'absolute',
    right: 8,
    top: 8,
    width: 56,
    zIndex: 3,
  },
  powerButtonImage: {
    height: 56,
    width: 56,
  },
  deviceCardArrow: {
    alignItems: 'center',
    backgroundColor: '#fffaf4',
    borderRadius: 22,
    bottom: 13,
    height: 42,
    justifyContent: 'center',
    position: 'absolute',
    right: 13,
    width: 42,
    zIndex: 3,
  },
  deviceCardArrowText: {
    color: '#c76a1c',
    fontSize: 34,
    fontWeight: '300',
    lineHeight: 36,
    marginTop: -4,
  },
  powerButtonPending: {
    opacity: 0.55,
  },
  airflowAnimation: {
    backgroundColor: '#fff3e8',
    borderColor: '#ffd1ae',
    borderRadius: 16,
    borderWidth: 1,
    flex: 1,
    padding: 9,
  },
  airflowLabelRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  airflowLabel: {
    color: '#a65126',
    fontSize: 11,
    fontWeight: '800',
  },
  airflowToggle: {
    color: '#ef7e2e',
    fontSize: 12,
  },
  airflowScene: {
    alignItems: 'center',
    flexDirection: 'row',
    height: 67,
    justifyContent: 'space-between',
    marginTop: 4,
  },
  airflowInlet: {
    alignItems: 'center',
    width: 34,
  },
  airflowOutlet: {
    alignItems: 'center',
    width: 42,
  },
  airflowArrow: {
    color: '#ef8a4a',
    fontSize: 30,
    lineHeight: 25,
  },
  airflowSmallLabel: {
    color: '#9e755c',
    fontSize: 8,
    textAlign: 'center',
  },
  airflowLines: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 0,
  },
  airflowLine: {
    color: '#f58c46',
    fontSize: 22,
    lineHeight: 20,
    marginHorizontal: -2,
  },
  miniDevice: {
    alignItems: 'center',
    height: 61,
    justifyContent: 'flex-end',
    width: 36,
  },
  miniDeviceTop: {
    backgroundColor: '#dddcd5',
    borderRadius: 12,
    height: 7,
    width: 25,
  },
  miniDeviceBody: {
    alignItems: 'center',
    backgroundColor: '#f3f1eb',
    borderColor: '#d4d0c7',
    borderRadius: 6,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
    width: 29,
  },
  miniFan: {
    alignItems: 'center',
    backgroundColor: '#d9d9d2',
    borderRadius: 9,
    height: 18,
    justifyContent: 'center',
    width: 18,
  },
  miniFanDot: {
    backgroundColor: '#61625d',
    borderRadius: 3,
    height: 5,
    position: 'absolute',
    width: 5,
  },
  miniFanBlade: {
    backgroundColor: '#888b83',
    borderRadius: 5,
    height: 2,
    position: 'absolute',
    width: 13,
  },
  miniWaterMark: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniWaterText: {
    fontSize: 12,
  },
  miniWaterTank: {
    backgroundColor: '#91adb5',
    borderRadius: 2,
    bottom: 4,
    height: 7,
    position: 'absolute',
    width: 17,
  },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: '#fff8f1',
    borderColor: '#f6c7a5',
    borderRadius: 20,
    borderWidth: 1.2,
    marginTop: 11,
    minHeight: 0,
    paddingHorizontal: 18,
    paddingBottom: 14,
    paddingTop: 10,
  },
  stateCard: {
    alignItems: 'center',
    backgroundColor: '#fff8f1',
    borderColor: '#f6c7a5',
    borderRadius: 20,
    borderWidth: 1.2,
    justifyContent: 'center',
    marginTop: 11,
    minHeight: 92,
    paddingHorizontal: 18,
  },
  stateText: {
    color: '#754122',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyIllustration: {
    aspectRatio: 1672 / 941,
    maxWidth: 300,
    position: 'relative',
    width: '100%',
  },
  emptyDevicesImage: {
    height: '100%',
    width: '100%',
  },
  emptyDeviceAir: {
    backgroundColor: '#efeee8',
    borderColor: '#d5d0c9',
    borderRadius: 15,
    borderWidth: 1,
    bottom: 4,
    height: 48,
    left: 40,
    position: 'absolute',
    transform: [{rotate: '-3deg'}],
    width: 34,
  },
  emptyFan: {
    alignItems: 'center',
    backgroundColor: '#d4d7d1',
    borderRadius: 10,
    height: 17,
    justifyContent: 'center',
    margin: 5,
    width: 17,
  },
  emptyDeviceDry: {
    backgroundColor: '#f2f0e9',
    borderColor: '#d5d0c9',
    borderRadius: 6,
    borderWidth: 1,
    bottom: 5,
    height: 45,
    position: 'absolute',
    right: 43,
    width: 34,
  },
  emptyTank: {
    backgroundColor: '#91acb3',
    borderRadius: 3,
    bottom: 6,
    height: 10,
    left: 5,
    position: 'absolute',
    right: 5,
  },
  emptyAirflow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 0,
    left: 4,
    position: 'absolute',
    top: 24,
  },
  emptyAirflowRight: {
    left: undefined,
    right: 3,
    top: 29,
  },
  emptyAirflowText: {
    color: '#8faeb4',
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 19,
    marginHorizontal: -2,
  },
  emptyAirLine: {
    color: '#8faeb4',
    fontSize: 32,
    position: 'absolute',
  },
  emptySpark: {
    color: '#d89a6b',
    fontSize: 13,
    position: 'absolute',
  },
  emptyTitle: {
    color: '#754122',
    fontSize: 14,
    fontWeight: '800',
    marginTop: 0,
    textAlign: 'center',
  },
  emptySub: {
    color: '#6a625d',
    fontSize: 10,
    lineHeight: 13,
    marginTop: 3,
    textAlign: 'center',
  },
  addDeviceButton: {
    backgroundColor: '#ff8120',
    borderRadius: 23,
    elevation: 3,
    marginTop: 8,
    paddingHorizontal: 20,
    paddingVertical: 7,
  },
  addDeviceText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
  },
  environmentSection: {
    marginTop: 21,
  },
  environmentCard: {
    backgroundColor: '#fff9f3',
    borderColor: '#f6d4bd',
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: 'row',
    marginTop: 9,
    paddingVertical: 7,
  },
  environmentItem: {
    alignItems: 'center',
    borderRightColor: '#ecd9cd',
    borderRightWidth: 1,
    flex: 1,
    minHeight: 60,
    paddingHorizontal: 4,
  },
  environmentLabel: {
    color: '#6b625c',
    fontSize: 8,
    textAlign: 'center',
  },
  gaugeArc: {
    color: '#ff8a28',
    fontSize: 25,
    lineHeight: 22,
    marginTop: 3,
  },
  gaugeGood: {
    color: '#ed691d',
    fontSize: 12,
    fontWeight: '800',
    marginTop: -3,
  },
  gaugeIcon: {
    color: '#f48232',
    fontSize: 20,
    height: 26,
    marginTop: 2,
  },
  gaugeValue: {
    color: '#151719',
    fontSize: 10,
    fontWeight: '800',
    marginTop: 3,
  },
  bottomNavigation: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,249,243,0.98)',
    borderColor: '#f7dac5',
    borderRadius: 31,
    borderWidth: 1,
    elevation: 8,
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginHorizontal: 16,
    marginTop: 8,
    paddingHorizontal: 4,
    paddingVertical: 6,
    shadowColor: '#d47c45',
    shadowOpacity: 0.18,
    shadowRadius: 12,
  },
  bottomActive: {
    alignItems: 'center',
    backgroundColor: '#ff7c17',
    borderRadius: 25,
    minWidth: 67,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  bottomItem: {
    alignItems: 'center',
    minWidth: 53,
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
  bottomIcon: {
    color: '#ed9564',
    fontSize: 21,
    height: 24,
  },
  bottomText: {
    color: '#6d6661',
    fontSize: 10,
    marginTop: 2,
  },
  bottomActiveText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
  },
  bottomActiveIcon: {
    color: '#fff',
    fontSize: 21,
    height: 24,
  },
  noticeBanner: {
    backgroundColor: '#fff0e3',
    borderColor: '#ffc59d',
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  noticeText: {
    color: '#ad531f',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
});

export default HomeScreen;
