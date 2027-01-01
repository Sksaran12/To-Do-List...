import { useState } from 'react';
import { BottomNav } from './components/BottomNav.jsx';
import { ConfirmDialog } from './components/ConfirmDialog.jsx';
import { FilterBar } from './components/FilterBar.jsx';
import { Header } from './components/Header.jsx';
import { HistoryView } from './components/HistoryView.jsx';
import { CloseIcon, RefreshIcon } from './components/Icons.jsx';
import { OfflineBanner } from './components/OfflineBanner.jsx';
import { ProgressCard } from './components/ProgressCard.jsx';
import { TaskForm } from './components/TaskForm.jsx';
import { TaskList } from './components/TaskList.jsx';
import { useTasks } from './hooks/useTasks.js';
import { useTheme } from './hooks/useTheme.js';

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const state = useTasks();
  const [confirmAction, setConfirmAction] = useState(null);

  function askToResetToday() {
    setConfirmAction({
      title: 'Reset today?',
      message: "Today's tasks will be archived, not deleted — you can still see them in History. Unfinished tasks from earlier days stay active.",
      confirmLabel: 'Archive today',
      onConfirm: () => {
        state.clearToday();
        setConfirmAction(null);
      },
    });
  }

  return (
    <div className="app-shell">
      <div className="ambient-canvas" aria-hidden="true" />

      <main className="app-container">
        <Header
          today={state.today}
          theme={theme}
          onToggleTheme={toggleTheme}
          tab={state.tab}
        />

        {state.offline && <OfflineBanner onRetry={state.reload} busy={state.loading} />}

        {state.error && (
          <div className="error-toast" role="alert">
            <span>{state.error}</span>
            <button
              type="button"
              className="toast-close"
              onClick={state.dismissError}
              aria-label="Dismiss error"
            >
              <CloseIcon size={16} />
            </button>
          </div>
        )}

        {state.tab === 'today' ? (
          <>
            <ProgressCard
              stats={state.day.stats}
              yesterday={state.history.yesterday}
              theme={theme}
            />
            <TaskForm onAdd={state.addTask} busy={state.busy} />
            <div className="section-label">
              <span>Task list</span>
              <span className="section-rule" aria-hidden="true" />
            </div>
            <FilterBar
              filter={state.filter}
              onChange={state.setFilter}
              total={state.day.tasks.length}
              active={state.activeCount}
              completed={state.completedCount}
            />
            <TaskList
              tasks={state.visibleTasks}
              loading={state.loading}
              filter={state.filter}
              onToggle={state.toggleTask}
              onDelete={state.deleteTask}
              busy={state.busy}
            />

            <div className="today-actions">
              {state.completedCount > 0 && (
                <button
                  type="button"
                  className="button button--ghost"
                  onClick={state.clearCompleted}
                  disabled={state.busy}
                >
                  Clear completed
                </button>
              )}
              {state.day.tasks.length > 0 && (
                <button
                  type="button"
                  className="button button--ghost danger-text"
                  onClick={askToResetToday}
                >
                  Reset today
                </button>
              )}
              <button
                type="button"
                className="button button--ghost icon-only"
                onClick={state.reload}
                disabled={state.loading}
                aria-label="Reload tasks"
              >
                <RefreshIcon size={16} />
              </button>
            </div>
          </>
        ) : (
          <HistoryView
            history={state.history}
            today={state.today}
            offline={state.offline}
            theme={theme}
          />
        )}
      </main>

      <BottomNav
        tab={state.tab}
        onChange={state.setTab}
        activeCount={state.activeCount}
        theme={theme}
      />

      {confirmAction && (
        <ConfirmDialog
          title={confirmAction.title}
          message={confirmAction.message}
          confirmLabel={confirmAction.confirmLabel}
          onConfirm={confirmAction.onConfirm}
          onCancel={() => setConfirmAction(null)}
        />
      )}
    </div>
  );
}
