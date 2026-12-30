import { useEffect, useState } from 'react';
import { todoApi } from '../api.js';
import { useCoarsePointer } from '../hooks/useCoarsePointer.js';
import { loadLocalDay } from '../localStore.js';
import { formatShortDay, formatWeekday } from '../utils/date.js';
import { CheckIcon, HistoryIcon } from './Icons.jsx';
import Counter from './react-bits/Counter.jsx';
import SpotlightCard from './react-bits/SpotlightCard.jsx';

/** Weekly completion chart + archived tasks for the selected day. */
export function HistoryView({ history, today, offline, theme }) {
  const [selectedDate, setSelectedDate] = useState(today);
  const [archive, setArchive] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setSelectedDate(today);
  }, [today]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    async function loadArchive() {
      try {
        if (offline) throw new TypeError('offline');
        const data = await todoApi.getArchive(selectedDate);
        if (active) setArchive(data.tasks);
      } catch {
        if (active) setArchive(loadLocalDay(selectedDate).tasks);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadArchive();
    return () => {
      active = false;
    };
  }, [selectedDate, offline]);

  const { daily = [], yesterday } = history;
  const weeklyTotal = daily.reduce((sum, item) => sum + item.totalTasks, 0);
  const weeklyCompleted = daily.reduce((sum, item) => sum + item.completedTasks, 0);
  const weeklyRate = weeklyTotal === 0 ? 0 : Math.round((weeklyCompleted / weeklyTotal) * 100);
  const dark = theme === 'dark';
  const compact = useCoarsePointer();

  const summary = (
    <>
      <div className="hero-top">
        <div>
          <p className="overline">Last 7 days</p>
          <div className="hero-count">
            {compact ? (
              <span className="plain-stat">
                {weeklyCompleted} / {weeklyTotal}
              </span>
            ) : (
              <Counter
                value={weeklyCompleted}
                fontSize={30}
                fontWeight={700}
                suffix={` / ${weeklyTotal}`}
                intro={false}
              />
            )}
          </div>
          <p className="hero-subtitle">tasks completed this week</p>
        </div>
        <div className="hero-percent">
          {compact ? (
            <span className="plain-percent">{weeklyRate}%</span>
          ) : (
            <Counter
              value={weeklyRate}
              fontSize={42}
              fontWeight={700}
              suffix="%"
              intro={false}
              textColor="var(--color-primary)"
            />
          )}
        </div>
      </div>
      {yesterday && (
        <div className="yesterday-chip">
          <HistoryIcon size={16} />
          <span>
            Yesterday: <strong>{yesterday.completedTasks}/{yesterday.totalTasks}</strong> completed
          </span>
          <span className="yesterday-rate">{yesterday.completionPercentage}%</span>
        </div>
      )}
    </>
  );

  return (
    <div className="history-view">
      {compact ? (
        <section className="glass-card hero-card" aria-label="Weekly summary">
          {summary}
        </section>
      ) : (
        <SpotlightCard
          className="hero-card"
          theme={dark ? 'dark' : 'light'}
          spotlightColor={dark ? 'rgba(45, 212, 191, 0.28)' : 'rgba(13, 148, 136, 0.22)'}
          intensity={0.2}
          ambient
          style={{
            '--spotlight-card-surface': 'var(--glass-bg)',
            '--spotlight-card-shadow': 'var(--glass-shadow)',
            '--spotlight-card-border': 'var(--glass-border)',
          }}
        >
          {summary}
        </SpotlightCard>
      )}

      <section className="glass-card chart-card" aria-label="Daily completion chart">
        <div className="card-heading">
          <h2>Daily activity</h2>
          <p>Tap a day to inspect its archived tasks</p>
        </div>
        <div className="chart-bars">
          {daily.map((item) => {
            const isSelected = item.date === selectedDate;
            const isToday = item.date === today;
            const barHeight = item.totalTasks === 0 ? 6 : Math.max(12, item.completionPercentage);
            return (
              <button
                key={item.date}
                type="button"
                className={`chart-day ${isSelected ? 'is-selected' : ''}`}
                onClick={() => setSelectedDate(item.date)}
                aria-pressed={isSelected}
                aria-label={`${formatShortDay(item.date)}: ${item.completedTasks} of ${item.totalTasks} tasks completed`}
              >
                <span className="chart-count">
                  {item.totalTasks > 0 ? `${item.completedTasks}/${item.totalTasks}` : '–'}
                </span>
                <span className="chart-bar-track">
                  <span
                    className={`chart-bar-fill ${isToday ? 'is-today' : ''}`}
                    style={{ height: `${barHeight}%` }}
                  />
                </span>
                <span className="chart-weekday">{formatWeekday(item.date)}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="glass-card archive-card" aria-label="Archived tasks">
        <div className="archive-header">
          <h2>{formatShortDay(selectedDate)}</h2>
          <span className="archive-badge">
            {archive ? `${archive.length} task${archive.length === 1 ? '' : 's'}` : '...'}
          </span>
        </div>
        {loading ? (
          <p className="muted-text">Loading archive...</p>
        ) : archive && archive.length > 0 ? (
          <ul className="archive-list">
            {archive.map((task) => (
              <li key={task.id} className={`archive-item ${task.completed ? 'is-completed' : ''}`}>
                <span className="archive-status" aria-hidden="true">
                  {task.completed ? <CheckIcon size={16} /> : <span className="archive-dot" />}
                </span>
                <span className="task-title">{task.title}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted-text">No tasks were recorded for this day.</p>
        )}
      </section>
    </div>
  );
}
