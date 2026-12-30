import { useCoarsePointer } from '../hooks/useCoarsePointer.js';
import Counter from './react-bits/Counter.jsx';
import SpotlightCard from './react-bits/SpotlightCard.jsx';
import { HistoryIcon } from './Icons.jsx';

export function ProgressCard({ stats, yesterday, theme }) {
  const compact = useCoarsePointer();
  const { totalTasks, completedTasks, completionPercentage } = stats;
  const dark = theme === 'dark';

  const content = (
    <>
      <div className="hero-top">
        <div>
          <p className="overline">Daily progress</p>
          <div className="hero-count">
            {compact ? (
              <span className="plain-stat">
                {completedTasks} / {totalTasks}
              </span>
            ) : (
              <Counter
                value={completedTasks}
                fontSize={30}
                fontWeight={700}
                suffix={` / ${totalTasks}`}
                intro={false}
              />
            )}
          </div>
          <p className="hero-subtitle">tasks completed today</p>
        </div>
        <div className="hero-percent">
          {compact ? (
            <span className="plain-percent">{completionPercentage}%</span>
          ) : (
            <Counter
              value={completionPercentage}
              fontSize={42}
              fontWeight={700}
              suffix="%"
              intro={false}
              textColor="var(--color-primary)"
            />
          )}
        </div>
      </div>

      <div
        className="progress-track"
        role="progressbar"
        aria-valuenow={completionPercentage}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Tasks completed today"
      >
        <div className="progress-fill" style={{ width: `${completionPercentage}%` }} />
      </div>

      <div className={`yesterday-chip ${yesterday ? '' : 'is-muted'}`}>
        <HistoryIcon size={16} />
        {yesterday ? (
          <>
            <span>
              Yesterday: <strong>{yesterday.completedTasks}/{yesterday.totalTasks}</strong> completed
            </span>
            <span className="yesterday-rate">{yesterday.completionPercentage}%</span>
          </>
        ) : (
          <span>No tasks recorded yesterday</span>
        )}
      </div>
    </>
  );

  if (compact) {
    return (
      <section className="glass-card hero-card" aria-label="Daily progress">
        {content}
      </section>
    );
  }

  return (
    <SpotlightCard
      className="hero-card"
      theme={dark ? 'dark' : 'light'}
      spotlightColor={dark ? 'rgba(45, 212, 191, 0.30)' : 'rgba(13, 148, 136, 0.24)'}
      intensity={0.24}
      spotlightSize={320}
      ambient
      style={{
        '--spotlight-card-surface': 'var(--glass-bg)',
        '--spotlight-card-shadow': 'var(--glass-shadow)',
        '--spotlight-card-border': 'var(--glass-border)',
      }}
    >
      {content}
    </SpotlightCard>
  );
}
