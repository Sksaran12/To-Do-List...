import SpringCheck from './react-bits/SpringCheck.jsx';
import { TrashIcon } from './Icons.jsx';

export function TaskItem({ task, onToggle, onDelete, busy }) {
  return (
    <li className={`task-card priority-${task.priority} ${task.completed ? 'is-completed' : ''}`}>
      <SpringCheck
        className="task-spring"
        label={task.title}
        checked={task.completed}
        onChange={() => onToggle(task)}
        disabled={busy}
        color="var(--color-foreground)"
        fillColor="var(--color-primary-strong)"
        checkColor="var(--color-on-primary)"
        boxSize={26}
        boxRadius={9}
        fontSize={16}
        doneOpacity={0.52}
        strikeLag={0.1}
        ariaLabel={`${task.completed ? 'Mark incomplete' : 'Mark complete'}: ${task.title}`}
      />
      {task.carriedOver && <span className="carried-badge" title="Broken forward from an earlier day">Carried</span>}
      <span className={`priority-pill priority-pill--${task.priority}`}>{task.priority}</span>
      <button
        type="button"
        className="icon-button delete-button"
        onClick={() => onDelete(task.id)}
        disabled={busy}
        aria-label={`Delete task: ${task.title}`}
      >
        <TrashIcon size={18} />
      </button>
    </li>
  );
}
