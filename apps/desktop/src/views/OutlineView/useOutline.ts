import { useContext } from 'react';
import type { OutlineContextValue } from './OutlineContext';
import { OutlineContext } from './OutlineContext';

function useOutline(): OutlineContextValue {
  const context = useContext(OutlineContext);
  if (!context) {
    throw new Error('useOutline must be used within an OutlineProvider');
  }
  return context;
}

export default useOutline;
