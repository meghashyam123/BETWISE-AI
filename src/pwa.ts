import { toast } from 'sonner';
import { registerSW } from 'virtual:pwa-register';
export const start = () => { const update = registerSW({ onNeedRefresh: () => { toast('A new version is ready', { duration: Infinity, action: { label: 'Reload', onClick: () => void update(true) } }); }, onOfflineReady: () => { toast('Betwise now works offline'); } }); };
