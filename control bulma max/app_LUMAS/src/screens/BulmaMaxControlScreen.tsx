import React, {useEffect, useMemo, useRef} from 'react';
import {Alert, BackHandler, Platform, StyleSheet, View, useWindowDimensions} from 'react-native';
import {User} from '@react-native-firebase/auth';
import {WebView, WebViewMessageEvent} from 'react-native-webview';
import {LumiasDevice, sendDeviceCommand} from '../services/devices';

const controlViewUri = 'file:///android_asset/bulma-max-control.html';
const ControlWebView = WebView as unknown as React.ComponentType<any>;

type ControlOverrides = {
  power?: boolean;
  mode?: string;
  led?: boolean;
  lock?: boolean;
};

function buildControlPayload(device: LumiasDevice, overrides: ControlOverrides) {
  const fanLevel = typeof device.fanLevel === 'number'
    ? Math.max(1, Math.min(3, Math.round(device.fanLevel)))
    : 2;

  return {
    name: device.name,
    power: overrides.power ?? device.power,
    mode: overrides.mode ?? String(fanLevel),
    led: overrides.led ?? device.led ?? false,
    lock: overrides.lock ?? device.childLock ?? false,
    filter: device.filterLife ?? null,
    pm25: device.pm25 ?? null,
    online: device.online,
  };
}

function buildPerformanceBootstrapScript(liteMotion: boolean) {
  return `
    window.__lumiasLiteMotion = ${liteMotion ? 'true' : 'false'};
    window.__lumiasIgnoreInitialInteractionUntil = Date.now() + 700;
    document.addEventListener('click', function (event) {
      if (Date.now() < window.__lumiasIgnoreInitialInteractionUntil) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
    true;
  `;
}

function buildControlScript(payload: ReturnType<typeof buildControlPayload>, liteMotion: boolean) {
  return `
    (function () {
      var payload = ${JSON.stringify(payload)};
      window.__lumiasLiteMotion = ${liteMotion ? 'true' : 'false'};
      window.__lumiasIgnoreInitialInteractionUntil = Math.max(
        window.__lumiasIgnoreInitialInteractionUntil || 0,
        Date.now() + 250
      );
      document.documentElement.classList.toggle('lumias-lite', ${liteMotion ? 'true' : 'false'});
      if (!document.getElementById('lumiasMotionTuning')) {
        var motionStyle = document.createElement('style');
        motionStyle.id = 'lumiasMotionTuning';
        motionStyle.textContent = '.lumias-lite .flow{filter:none!important}.lumias-lite .flow path{animation-duration:4.8s!important}.lumias-lite .dot{animation:none!important;filter:none!important}.lumias-lite .track{filter:none!important}.lumias-lite .current .dial::after{animation:none!important;opacity:.45!important}.lumias-lite .art{transition:none!important}.lumias-lite dialog::backdrop{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}';
        (document.head || document.documentElement).appendChild(motionStyle);
      }
      function send(action, value) {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({action: action, value: value}));
        }
      }
      function findButton(target) {
        while (target && target !== document) {
          if (target.tagName === 'BUTTON') return target;
          target = target.parentNode;
        }
        return null;
      }
      function sync(next) {
        if (typeof state === 'undefined' || typeof render !== 'function') return;
        Object.assign(state, next);
        render();
        var connected = document.querySelector('.connected');
        if (connected) connected.textContent = next.online ? 'Đã kết nối' : 'Chưa kết nối';
        var filterLabel = document.getElementById('lifeLabel');
        var filterBar = document.getElementById('life');
        if (filterLabel && next.filter == null) {
          filterLabel.textContent = '—';
          if (filterBar) filterBar.style.width = '0%';
        }
        var pm = document.getElementById('pm');
        var unit = document.getElementById('unit');
        if (pm && unit && next.pm25 == null) {
          pm.textContent = '—';
          unit.hidden = true;
        }
      }
      window.__lumiasSyncControl = sync;
      if (!window.__lumiasBridgeReady) {
        window.__lumiasBridgeReady = true;
        ['power', 'led', 'lock', 'devices'].forEach(function (id) {
          var node = document.getElementById(id);
          if (!node) return;
          node.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopImmediatePropagation();
            var value;
            if (id === 'power') {
              if (!guard()) return;
              state.power = !state.power;
              state.end = state.hours = 0;
              value = state.power;
            }
            if (id === 'led') {
              if (!state.power || !guard()) return;
              state.led = !state.led;
              value = state.led;
            }
            if (id === 'lock') {
              state.lock = !state.lock;
              value = state.lock;
            }
            render();
            send(id === 'devices' ? 'back' : id, value);
          }, true);
        });
        var choices = document.getElementById('choices');
        if (choices) choices.addEventListener('click', function (event) {
          var button = findButton(event.target);
          if (!button || !button.dataset || !button.dataset.mode) return;
          event.preventDefault();
          event.stopImmediatePropagation();
          var mode = button.dataset.mode === 'manual' ? '2' : button.dataset.mode;
          if (!state.power || state.lock) return;
          selectMode(mode);
          send('mode', mode);
        }, true);
      }
      sync(payload);
      true;
    })();
  `;
}

export default function BulmaMaxControlScreen({
  device,
  user,
  onBack,
}: {
  device: LumiasDevice;
  user: User;
  onBack: () => void;
}) {
  const webView = useRef<any>(null);
  const {width} = useWindowDimensions();
  // Keep the WebView animation budget predictable on Android devices, including
  // newer entry-level phones whose GPU can still stutter on layered filters.
  // Older/smaller iPhones get the same safe profile without changing the view.
  const liteMotion = Platform.OS === 'android'
    ? true
    : Platform.OS === 'ios' && (Number(Platform.Version) <= 15 || width <= 375);
  // The HTML view applies taps locally. Keep the optimistic command outside
  // React so parent/Firebase refreshes cannot overwrite it with stale data and
  // every tap still avoids a full WebView re-injection.
  const optimisticOverrides = useRef<ControlOverrides>({});
  const payload = useMemo(
    () => buildControlPayload(device, optimisticOverrides.current),
    [device],
  );

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack]);

  useEffect(() => {
    webView.current?.injectJavaScript(buildControlScript(payload, liteMotion));
  }, [liteMotion, payload]);

  const onMessage = (event: WebViewMessageEvent) => {
    let message: {action?: string; value?: unknown} = {};
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }

    const action = message.action;
    if (!action) return;
    if (action === 'back') {
      onBack();
      return;
    }
    if (['settings', 'devices'].includes(action)) return;

    let commandType = action;
    let value = message.value;
    if (action === 'mode') {
      commandType = 'fanLevel';
      value = Number(value);
    }

    // The WebView has already painted the new state optimistically. Do not
    // update React here: that would reload the whole HTML view on every tap.
    if (action === 'power' || action === 'led' || action === 'lock') {
      optimisticOverrides.current[action] = Boolean(value);
    }
    if (action === 'mode') optimisticOverrides.current.mode = String(value);

    void sendDeviceCommand(user.uid, device.id, commandType, value).catch(() => {
      Alert.alert('Chưa gửi được lệnh', 'Firebase chưa nhận được lệnh. Hãy kiểm tra kết nối thiết bị và thử lại.');
    });
  };

  return (
    <View style={styles.screen}>
      <ControlWebView
        ref={webView}
        accessibilityLabel="Điều khiển Lumias Bulma Max"
        allowFileAccess
        androidLayerType="hardware"
        cacheEnabled
        domStorageEnabled
        javaScriptEnabled
        injectedJavaScriptBeforeContentLoaded={buildPerformanceBootstrapScript(liteMotion)}
        onLoadEnd={() => webView.current?.injectJavaScript(buildControlScript(payload, liteMotion))}
        onMessage={onMessage}
        originWhitelist={['*']}
        scrollEnabled
        source={{uri: controlViewUri}}
        style={styles.webView}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {backgroundColor: '#f8f6f3', flex: 1},
  webView: {backgroundColor: '#f8f6f3', flex: 1},
});
