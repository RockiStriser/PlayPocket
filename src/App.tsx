import { MobileController } from './mobile/MobileController';
import { TvConsole } from './tv/TvConsole';

export default function App() {
  const isMobileController =
    typeof window !== 'undefined' && window.location.pathname.startsWith('/play');

  return isMobileController ? <MobileController /> : <TvConsole />;
}
