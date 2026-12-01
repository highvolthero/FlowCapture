import {createRoot} from 'react-dom/client';
import {ErrorBoundary} from '../components/ErrorBoundary';
import '../index.css';
import {DashboardApp} from './DashboardApp';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <DashboardApp />
  </ErrorBoundary>
);
