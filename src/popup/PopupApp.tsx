import {Toaster} from 'sonner';
import {ErrorBoundary} from '../components/ErrorBoundary';
import {ExtensionPopupView} from '../components/ExtensionPopupView';
import {useSettings} from '../hooks/useTheme';

export function PopupApp() {
  useSettings();
  return (
    <ErrorBoundary>
      <ExtensionPopupView />
      <Toaster position="bottom-center" richColors />
    </ErrorBoundary>
  );
}
