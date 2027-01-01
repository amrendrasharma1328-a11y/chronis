import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './hooks/useAuth';
import { ThemeProvider } from './hooks/useTheme';
import AppLayout from './layouts/AppLayout';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import Devices from './pages/Devices';
import Events from './pages/Events';
import Memories from './pages/Memories';
import Ask from './pages/Ask';
import Settings from './pages/Settings';
import Profile from './pages/Profile';
import './styles/index.css';

createRoot(document.getElementById('root')).render(
  <ThemeProvider><BrowserRouter><AuthProvider><Routes>
    <Route path="/login" element={<Auth key="login" />} />
    <Route path="/signup" element={<Auth key="signup" signup />} />
    <Route element={<AppLayout />}>
      <Route index element={<Dashboard />} />
      <Route path="devices" element={<Devices />} />
      <Route path="events" element={<Events />} />
      <Route path="memories" element={<Memories />} />
      <Route path="ask" element={<Ask />} />
      <Route path="settings" element={<Settings />} />
      <Route path="profile" element={<Profile />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></AuthProvider></BrowserRouter></ThemeProvider>
);
