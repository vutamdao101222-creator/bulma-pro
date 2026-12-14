import React, {useEffect, useRef, useState} from 'react';
import {
  Animated,
  Easing,
  Modal,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {User} from '@react-native-firebase/auth';
import {Circle, ClipPath, Defs, G, Path, Svg} from 'react-native-svg';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {StaticEmblem, Wordmark} from '../components/LumiasBrand';
import {linkDeviceToUser, LumiasDevice, sendPowerCommand, subscribeToUserDevices} from '../services/devices';

const roomHeroImage = require('../assets/room-hero.png');
const emptyDevicesImage = require('../assets/empty-devices-transparent.png');
const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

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
      <Image source={roomHeroImage} resizeMode="contain" style={styles.roomHeroImage} />
      <AirflowOverlay />
    </View>
  );
}

function AirflowOverlay() {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 2200,
        easing: Easing.linear,
        useNativeDriver: false,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [progress]);

  const dashOffset = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -460],
  });
  const particleOpacity = progress.interpolate({
    inputRange: [0, 0.2, 0.8, 1],
    outputRange: [0.25, 0.9, 0.75, 0.25],
  });

  return (
    <Svg pointerEvents="none" style={styles.airflowOverlay} viewBox="0 0 553 309">
      <Defs>
        <ClipPath id="airflowSafeArea">
          <Path d="M0 0H553V309H0ZM15 72H226V109H15ZM407 190H552V227H407Z" fillRule="evenodd" clipRule="evenodd" />
        </ClipPath>
      </Defs>
      <G clipPath="url(#airflowSafeArea)" fill="none" strokeLinecap="round" strokeLinejoin="round">
        {[
          'M245 157 C242 137 224 126 199 131 C152 140 101 157 72 183 S48 224 102 230 S183 213 211 199',
          'M248 157 C253 134 256 104 238 80 S195 40 128 44 S48 53 20 62',
          'M241 157 C233 143 207 143 179 156 S116 184 58 181 S23 168 7 153',
          'M365 165 C363 143 379 128 413 124 S474 101 506 114 S545 144 554 176',
          'M368 165 C373 140 365 101 391 75 S465 44 516 59 S542 76 559 84',
          'M362 165 C374 150 407 149 444 158 S500 184 550 180',
        ].map((path, index) => (
          <G key={path}>
            <Path d={path} stroke="#fffaf0" strokeWidth={5.5} opacity={0.24 - (index % 3) * 0.03} />
            <AnimatedPath d={path} stroke="#ffffff" strokeWidth={index % 3 === 1 ? 1.35 : 1} strokeDasharray="62 170" strokeDashoffset={dashOffset} opacity={0.65 - (index % 3) * 0.08} />
          </G>
        ))}
      </G>
      <G fill="#f5c987">
        <AnimatedCircle cx="150" cy="184" r="2.8" opacity={particleOpacity} />
        <AnimatedCircle cx="95" cy="220" r="2.2" opacity={particleOpacity} />
        <AnimatedCircle cx="470" cy="124" r="2.8" opacity={particleOpacity} />
        <AnimatedCircle cx="500" cy="177" r="2.2" opacity={particleOpacity} />
      </G>
    </Svg>
  );
}

function DeviceCard({device, uid, onNotice}: {device: LumiasDevice; uid: string; onNotice: (message: string) => void}) {
  const [pending, setPending] = useState(false);
  const [optimisticPower, setOptimisticPower] = useState<boolean | null>(null);
  const active = optimisticPower ?? device.power;
  const isAir = device.kind === 'air';

  useEffect(() => {
    setOptimisticPower(null);
  }, [device.power]);

  const togglePower = async () => {
    if (!device.online) {
      onNotice('Thiết bị đang ngoại tuyến, chưa thể gửi lệnh.');
      return;
    }

    const nextPower = !active;
    setPending(true);
    try {
      await sendPowerCommand(uid, device.id, nextPower);
      setOptimisticPower(nextPower);
      onNotice(`Đã gửi lệnh ${nextPower ? 'bật' : 'tắt'} tới ${device.name}.`);
    } catch {
      onNotice('Không gửi được lệnh. Hãy kiểm tra kết nối Firebase và thiết bị.');
    } finally {
      setPending(false);
    }
  };

  const metric = isAir
    ? device.pm25 === undefined ? 'PM2.5: Chưa có dữ liệu' : `PM2.5: ${device.pm25} µg/m³`
    : device.humidity === undefined ? 'Độ ẩm: Chưa có dữ liệu' : `Độ ẩm: ${device.humidity}%`;

  return (
    <View style={styles.deviceCard}>
      <View style={styles.deviceCardCopy}>
        <Text style={styles.deviceTitle}>{device.name}</Text>
        <Text style={styles.deviceModel}>{device.model}</Text>
        <View style={styles.activeBadge}>
          <View style={[styles.activeDot, !active && styles.activeDotOff]} />
          <Text style={styles.activeText}>{active ? 'Đang hoạt động' : device.online ? 'Đang tắt' : 'Ngoại tuyến'}</Text>
        </View>
        <Text style={styles.deviceMetric}>{metric}</Text>
        <Text style={styles.deviceMode}>Trạng thái: <Text style={styles.deviceModeStrong}>{device.online ? 'Đã kết nối' : 'Ngoại tuyến'}</Text></Text>
      </View>
      <View style={[styles.deviceIcon, !active && styles.deviceIconOff]}>
        {isAir ? <View style={styles.deviceAirGrid}><View style={styles.deviceAirDot} /></View> : <View style={styles.deviceDrop}><Text>💧</Text></View>}
      </View>
      <Pressable disabled={pending} onPress={togglePower} style={[styles.powerButton, pending && styles.powerButtonPending]}>
        <Text style={styles.powerText}>{pending ? '…' : '⏻'}</Text>
      </Pressable>
    </View>
  );
}

function EmptyDeviceIllustration() {
  return (
    <View style={styles.emptyIllustration}>
      <Image source={emptyDevicesImage} resizeMode="contain" style={styles.emptyDevicesImage} />
    </View>
  );
}

type HomeTab = 'home' | 'devices' | 'scenes' | 'stats' | 'profile';

function HomeScreen({user}: {user: User}) {
  const insets = useSafeAreaInsets();
  const [devices, setDevices] = useState<LumiasDevice[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(true);
  const [devicesError, setDevicesError] = useState(false);
  const [activeTab, setActiveTab] = useState<HomeTab>('home');
  const [selectedCategory, setSelectedCategory] = useState('Tất cả');
  const [notice, setNotice] = useState('');
  const [addDeviceOpen, setAddDeviceOpen] = useState(false);
  const [deviceIdInput, setDeviceIdInput] = useState('');
  const [linkingDevice, setLinkingDevice] = useState(false);
  const displayName = user.displayName?.trim() || user.email?.split('@')[0] || 'bạn';
  const shortName = displayName.split(' ').slice(-1)[0];
  const hasDevices = devices.length > 0;
  const airDevice = devices.find(device => device.kind === 'air');
  const dryDevice = devices.find(device => device.kind === 'dry');
  const pm25 = airDevice?.pm25 === undefined ? '—' : `${airDevice.pm25} µg/m³`;
  const temperature = airDevice?.temperature === undefined ? '—' : `${airDevice.temperature}°C`;
  const humidity = (dryDevice?.humidity ?? airDevice?.humidity) === undefined
    ? '—'
    : `${dryDevice?.humidity ?? airDevice?.humidity}%`;

  const showNotice = (message: string) => {
    setNotice(message);
  };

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

  const openAddDevice = () => {
    setDeviceIdInput('');
    setAddDeviceOpen(true);
  };

  const linkDevice = async () => {
    setLinkingDevice(true);
    try {
      await linkDeviceToUser(user.uid, deviceIdInput);
      setAddDeviceOpen(false);
      showNotice(`Đã liên kết thiết bị ${deviceIdInput.trim()}.`);
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      showNotice(code === 'DEVICE_NOT_FOUND'
        ? 'Không tìm thấy deviceId này trong Firebase.'
        : 'Không thể liên kết thiết bị. Hãy kiểm tra quyền Firebase.');
    } finally {
      setLinkingDevice(false);
    }
  };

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
              <Text style={styles.greeting}>Xin chào, {displayName} 👋</Text>
              <Text style={styles.greetingSub}>Chào buổi sáng!</Text>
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

        <View style={styles.weatherStrip}>
          <Text style={styles.weatherText}>Hà Nội • 24°C • Không khí trong lành ☀️</Text>
        </View>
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
              {devices.map(device => <DeviceCard key={device.id} device={device} uid={user.uid} onNotice={showNotice} />)}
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
              <View style={styles.environmentItem}><Text style={styles.environmentLabel}>Chất lượng không khí</Text><Text style={styles.gaugeArc}>◜</Text><Text style={styles.gaugeGood}>{airDevice?.pm25 === undefined ? '—' : 'Tốt'}</Text><Text style={styles.gaugeValue}>{pm25}</Text></View>
              <View style={styles.environmentItem}><Text style={styles.environmentLabel}>Nhiệt độ</Text><Text style={styles.gaugeIcon}>♨</Text><Text style={styles.gaugeValue}>{temperature}</Text></View>
              <View style={styles.environmentItem}><Text style={styles.environmentLabel}>Độ ẩm</Text><Text style={styles.gaugeIcon}>♨</Text><Text style={styles.gaugeValue}>{humidity}</Text></View>
              <View style={styles.environmentItem}><Text style={styles.environmentLabel}>PM2.5</Text><Text style={styles.gaugeIcon}>⁙</Text><Text style={styles.gaugeValue}>{pm25}</Text></View>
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
      <Modal
        animationType="fade"
        transparent
        visible={addDeviceOpen}
        onRequestClose={() => setAddDeviceOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.addDeviceModal}>
            <Text style={styles.modalTitle}>Thêm thiết bị</Text>
            <Text style={styles.modalSub}>Nhập deviceId đang có trong Firebase để liên kết vào tài khoản này.</Text>
            <TextInput
              autoCapitalize="none"
              autoCorrect={false}
              onChangeText={setDeviceIdInput}
              placeholder="Ví dụ: bulma-max-001"
              placeholderTextColor="#a79a91"
              style={styles.deviceIdInput}
              value={deviceIdInput}
            />
            <View style={styles.modalActions}>
              <Pressable onPress={() => setAddDeviceOpen(false)} style={styles.modalCancel}><Text style={styles.modalCancelText}>Hủy</Text></Pressable>
              <Pressable disabled={linkingDevice} onPress={linkDevice} style={styles.modalConfirm}><Text style={styles.modalConfirmText}>{linkingDevice ? 'Đang liên kết…' : 'Liên kết'}</Text></Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
homeRoot: {
    backgroundColor: '#fff8f2',
    flex: 1,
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
  greetingSub: {
    color: '#5e6267',
    fontSize: 12,
    marginTop: 3,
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
  weatherStrip: {
    backgroundColor: '#fff7f0',
    borderColor: '#ffd4b5',
    borderRadius: 19,
    borderWidth: 1,
    marginTop: 6,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  weatherText: {
    color: '#252a2e',
    fontSize: 11,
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
    aspectRatio: 553 / 309,
    backgroundColor: '#ead9cb',
    borderRadius: 17,
    overflow: 'hidden',
    position: 'relative',
  },
  roomHeroImage: {
    height: '100%',
    width: '100%',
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
    gap: 4,
    marginTop: 8,
    overflow: 'hidden',
  },
  category: {
    borderColor: '#f0bd99',
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  categoryActive: {
    backgroundColor: '#ff7b16',
    borderRadius: 18,
    elevation: 2,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  categoryActiveText: {
    color: '#fff',
    fontSize: 8,
    fontWeight: '800',
  },
  categoryText: {
    color: '#9e502b',
    fontSize: 8,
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
    flexDirection: 'row',
    gap: 10,
    marginTop: 11,
  },
  deviceCard: {
    backgroundColor: '#fff8f1',
    borderColor: '#f6bd91',
    borderRadius: 18,
    borderWidth: 1.2,
    flex: 1,
    minHeight: 118,
    overflow: 'hidden',
    padding: 10,
    position: 'relative',
  },
  deviceCardCopy: {
    paddingRight: 48,
  },
  deviceTitle: {
    color: '#151719',
    fontSize: 13,
    fontWeight: '800',
  },
  deviceModel: {
    color: '#5c6063',
    fontSize: 10,
    marginTop: 3,
  },
  activeBadge: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#e3f4e3',
    borderRadius: 9,
    flexDirection: 'row',
    marginTop: 7,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  activeDot: {
    backgroundColor: '#32aa5a',
    borderRadius: 4,
    height: 7,
    marginRight: 4,
    width: 7,
  },
  activeDotOff: {
    backgroundColor: '#b8aaa0',
  },
  activeText: {
    color: '#2c8c4c',
    fontSize: 10,
  },
  deviceMetric: {
    color: '#4e5355',
    fontSize: 10,
    marginTop: 7,
  },
  deviceMode: {
    color: '#4e5355',
    fontSize: 10,
    marginTop: 1,
  },
  deviceModeStrong: {
    color: '#232729',
    fontWeight: '800',
  },
  deviceIcon: {
    alignItems: 'center',
    backgroundColor: '#eeeae3',
    borderColor: '#d6d0c7',
    borderRadius: 10,
    borderWidth: 1,
    height: 40,
    justifyContent: 'center',
    position: 'absolute',
    right: 12,
    top: 15,
    width: 27,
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
    backgroundColor: '#ff881f',
    borderColor: '#ffd0a7',
    borderRadius: 22,
    borderWidth: 5,
    bottom: 10,
    elevation: 4,
    height: 38,
    justifyContent: 'center',
    position: 'absolute',
    right: 10,
    width: 38,
  },
  powerButtonPending: {
    opacity: 0.55,
  },
  powerText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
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
  modalBackdrop: {
    alignItems: 'center',
    backgroundColor: 'rgba(34, 25, 20, 0.42)',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  addDeviceModal: {
    backgroundColor: '#fffaf6',
    borderRadius: 22,
    padding: 20,
    width: '100%',
  },
  modalTitle: {
    color: '#3a2418',
    fontSize: 20,
    fontWeight: '900',
  },
  modalSub: {
    color: '#6f625b',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 7,
  },
  deviceIdInput: {
    borderColor: '#f0b98d',
    borderRadius: 12,
    borderWidth: 1,
    color: '#2e2b29',
    fontSize: 15,
    marginTop: 16,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'flex-end',
    marginTop: 16,
  },
  modalCancel: {
    borderColor: '#f0b98d',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  modalCancelText: {
    color: '#a45a2d',
    fontWeight: '700',
  },
  modalConfirm: {
    backgroundColor: '#ff8120',
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  modalConfirmText: {
    color: '#fff',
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
