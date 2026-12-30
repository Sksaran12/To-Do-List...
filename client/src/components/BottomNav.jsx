import { HistoryIcon, TodayIcon } from './Icons.jsx';

/**
 * Tap-safe bottom navigation used on every device. Plain buttons keep
 * Today/History switching instant and reliable with mouse, touch, and keyboard.
 */
export function BottomNav({ tab, onChange, activeCount }) {
  return (
    <div className="bottom-nav-wrap">
      <nav className="simple-bottom-nav" aria-label="Main navigation">
        <button
          type="button"
          className={`simple-nav-tab ${tab === 'today' ? 'is-active' : ''}`}
          aria-current={tab === 'today' ? 'page' : undefined}
          onClick={() => onChange('today')}
        >
          <TodayIcon size={18} />
          <span>Today</span>
          {activeCount > 0 && <span className="simple-nav-badge">{activeCount}</span>}
        </button>
        <button
          type="button"
          className={`simple-nav-tab ${tab === 'history' ? 'is-active' : ''}`}
          aria-current={tab === 'history' ? 'page' : undefined}
          onClick={() => onChange('history')}
        >
          <HistoryIcon size={18} />
          <span>History</span>
        </button>
      </nav>
    </div>
  );
}
