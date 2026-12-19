import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SideNav } from './components/sideNav/SideNav';
import { ErrorToast } from './components/ui/errorToast/ErrorToast';
import { WebSocketLogOn } from './components/webSocket/WebSocketLogOn';
import { GlobalStateProvider } from './context/GlobalStateContext';
import { WebSocketProvider } from './context/WebSocketContext';
import './index.css';
import { LivePage } from './pages/live/Live';
import { ConfigureMixPage } from './pages/mixes/ConfigureMix';
import { MixesPage } from './pages/mixes/Mixes';
import { OutputMappingPage } from './pages/outputs/OutputMapping';
import { StripsPage } from './pages/strips/Strips';
import { SamplingDataProvider } from './context/SamplingDataContext';

// Started from the iPad home screen, the app opens the live view
const startPage = window.matchMedia('(display-mode: standalone)').matches
  ? '/live'
  : '/strips';

function App() {
  return (
    <BrowserRouter>
      <GlobalStateProvider>
        <SamplingDataProvider>
          <WebSocketProvider>
            <WebSocketLogOn>
              <SideNav />
              <Routes>
                <>
                  <Route
                    path="/"
                    element={<Navigate to={startPage} replace />}
                  />
                  <Route path="/live" element={<LivePage />} />
                  <Route path="/strips" element={<StripsPage />} />
                  <Route path="/mixes" element={<MixesPage />} />
                  <Route path="/mixes/:mixId" element={<ConfigureMixPage />} />
                  <Route path="/outputs" element={<OutputMappingPage />} />
                  {/* e.g. the manifest start URL below the homepage path */}
                  <Route
                    path="*"
                    element={<Navigate to={startPage} replace />}
                  />
                </>
              </Routes>
              <ErrorToast />
            </WebSocketLogOn>
          </WebSocketProvider>
        </SamplingDataProvider>
      </GlobalStateProvider>
    </BrowserRouter>
  );
}

export default App;
