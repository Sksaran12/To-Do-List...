import { CheckIcon } from './Icons.jsx';
import { TaskItem } from './TaskItem.jsx';

export function TaskList({ tasks, loading, filter, onToggle, onDelete, busy }) {
  if (loading) {
    return (
      <div className="empty-state" aria-live="polite">
        <span className="empty-icon" aria-hidden="true">
          <CheckIcon size={22} />
        </span>
        <p>Loading your tasks...</p>
      </div>
    );
  }

  if (tasks.length === 0) {
    const message =
      filter === 'all'
        ? 'No tasks yet. Add your first task above to start the day.'
        : filter === 'active'
          ? 'No active tasks. Nice work!'
          : 'No completed tasks yet.';
    return (
      <div className="empty-state">
        <span className="empty-icon" aria-hidden="true">
          <CheckIcon size={22} />
        </span>
        <p>{message}</p>
      </div>
    );
  }

  return (
    <ul className="task-list">
      {tasks.map((task) => (
        <TaskItem
          key={task.id}
          task={task}
          onToggle={onToggle}
          onDelete={onDelete}
          busy={busy}
        />
      ))}
    </ul>
  );
}
