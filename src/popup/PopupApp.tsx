import {Toaster} from 'sonner';
import {ExtensionPopupView} from '../components/ExtensionPopupView';
import {useSettings} from '../hooks/useTheme';

export function PopupApp() {
  useSettings();
  return (
    <>
      <ExtensionPopupView />
      <Toaster position="bottom-center" richColors />
    </>
  );
}
