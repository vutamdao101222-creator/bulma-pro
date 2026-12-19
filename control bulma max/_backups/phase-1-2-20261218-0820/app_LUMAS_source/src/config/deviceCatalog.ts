import {ImageSourcePropType} from 'react-native';

// One product image is shared by every device with the same model.
// The model value comes from Firebase Realtime Database: devices/{deviceId}/meta/model.
const deviceImages: Record<string, ImageSourcePropType> = {
  'bulma-max': require('../../pic_device/bulma_max.png'),
};

export function getDeviceImage(model: string, name: string): ImageSourcePropType | undefined {
  const identity = `${model} ${name}`.toLowerCase();
  if (identity.includes('bulma') && identity.includes('max')) {
    return deviceImages['bulma-max'];
  }
  return undefined;
}
