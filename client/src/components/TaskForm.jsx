import { useState } from 'react';
import { PlusIcon } from './Icons.jsx';

const PRIORITIES = ['low', 'medium', 'high'];

export function TaskForm({ onAdd, busy }) {
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState('medium');

  function handleSubmit(event) {
    event.preventDefault();
    if (!title.trim() || busy) return;
    onAdd(title, priority);
    setTitle('');
  }

  return (
    <form className="task-form" onSubmit={handleSubmit}>
      <label className="sr-only" htmlFor="task-title">
        New task
      </label>
      <div className="composer">
        <input
          id="task-title"
          className="task-input"
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Add a task for today..."
          maxLength={200}
          autoComplete="off"
        />
        <button
          className="add-button"
          type="submit"
          disabled={busy || !title.trim()}
          aria-label="Add task"
        >
          <PlusIcon size={20} />
          <span>Add</span>
        </button>
      </div>

      <div className="priority-row" role="group" aria-label="Task priority">
        <span className="priority-label">Priority</span>
        {PRIORITIES.map((level) => (
          <button
            key={level}
            type="button"
            className={`priority-choice priority-choice--${level} ${
              priority === level ? 'is-selected' : ''
            }`}
            aria-pressed={priority === level}
            onClick={() => setPriority(level)}
          >
            <span className={`choice-dot choice-dot--${level}`} aria-hidden="true" />
            {level}
          </button>
        ))}
      </div>
    </form>
  );
}
