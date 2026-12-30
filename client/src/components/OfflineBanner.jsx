import { OfflineIcon, RefreshIcon } from './Icons.jsx';

export function OfflineBanner({ onRetry, busy }) {
  return (
    <div className="offline-banner" role="status">
      <OfflineIcon size={18} />
      <span>Offline mode — changes are saved on this device.</span>
      <button type="button" className="banner-retry" onClick={onRetry} disabled={busy}>
        <RefreshIcon size={16} />
        <span>Retry</span>
      </button>
    </div>
  );
}
