import { Platform } from 'react-native';
import DashboardScreen from '../screens/DashboardScreen';

export default function RoomsPreview() {
  return __DEV__ && Platform.OS==='web' ? <DashboardScreen preview/> : null;
}
