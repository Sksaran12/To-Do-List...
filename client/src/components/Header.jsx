import { useCoarsePointer } from '../hooks/useCoarsePointer.js';
import { formatDisplayDate } from '../utils/date.js';
import BlurText from './react-bits/BlurText.jsx';
import { CheckIcon, MoonIcon, SunIcon } from './Icons.jsx';

export function Header({ today, theme, onToggleTheme, tab }) {
  const compact = useCoarsePointer();
  const heading = tab === 'today' ? "Today's tasks" : 'Your history';

  return (
    <header className="app-header">
      <div className="brand-row">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <CheckIcon size={18} />
          </span>
          <span className="brand-name">Daily Todo</span>
        </div>
        <button
          type="button"
          className="icon-button theme-toggle"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </button>
      </div>

      <div className="date-pill">
        <span className="date-dot" aria-hidden="true" />
        {formatDisplayDate(today)}
      </div>

      {compact ? (
        <h1 className="display-heading">{heading}</h1>
      ) : (
        <BlurText
          key={heading}
          text={heading}
          className="display-heading"
          trigger="load"
          animateBy="words"
          effect="blur"
          delay={0}
          blur={6}
          distance={16}
          stepDuration={0.24}
        />
      )}
    </header>
  );
}
