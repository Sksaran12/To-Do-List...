import { useCoarsePointer } from '../hooks/useCoarsePointer.js';
import RubberSegment from './react-bits/RubberSegment.jsx';

export function FilterBar({ filter, onChange, total, active, completed }) {
  const compact = useCoarsePointer();
  const options = [
    { value: 'all', label: `All ${total}` },
    { value: 'active', label: `Active ${active}` },
    { value: 'completed', label: `Done ${completed}` },
  ];

  if (compact) {
    return (
      <div className="simple-segment" role="group" aria-label="Filter tasks">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`simple-segment__item ${filter === option.value ? 'is-active' : ''}`}
            aria-pressed={filter === option.value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="filter-wrap">
      <RubberSegment
        items={options}
        value={filter}
        onChange={onChange}
        size="lg"
        radius={14}
        className="filter-segment"
        aria-label="Filter tasks"
        trackColor="var(--segment-track)"
        thumbColor="var(--segment-thumb)"
        textColor="var(--segment-text)"
        activeTextColor="var(--segment-active-text)"
      />
    </div>
  );
}
