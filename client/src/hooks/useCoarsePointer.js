import { useEffect, useState } from 'react';

/**
 * Touch devices, tablets, landscape phones, and narrow windows use lighter
 * components with no continuous animation loops; large pointer-precise screens
 * keep the full React Bits motion set.
 */
function isCompactDevice() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    window.matchMedia('(max-width: 900px)').matches
  );
}

export function useCoarsePointer() {
  const [compact, setCompact] = useState(isCompactDevice);

  useEffect(() => {
    const coarse = window.matchMedia('(pointer: coarse)');
    const narrow = window.matchMedia('(max-width: 900px)');
    const update = () => setCompact(coarse.matches || narrow.matches);
    coarse.addEventListener('change', update);
    narrow.addEventListener('change', update);
    return () => {
      coarse.removeEventListener('change', update);
      narrow.removeEventListener('change', update);
    };
  }, []);

  return compact;
}
