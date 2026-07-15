import { CheckCircle2, Cloud, CloudOff, LoaderCircle } from 'lucide-react';
import type { EditorState } from '../types/processMap';

interface StatusBarProps {
  statusMessage: string;
  saveState: EditorState['saveState'];
  nodeCount: number;
  edgeCount: number;
}

/**
 * Displays editor feedback, object counts, and backend save status.
 */
export function StatusBar({ statusMessage, saveState, nodeCount, edgeCount }: StatusBarProps) {
  const icon = getSaveIcon(saveState);
  const saveLabel = getSaveLabel(saveState);

  return (
    <footer className="status-bar" aria-live="polite">
      <div className="status-message"><span className="status-dot" />{statusMessage}</div>
      <div className="status-metrics">
        <span>{nodeCount} nodes</span>
        <span>{edgeCount} links</span>
        <span className={`save-state save-state-${saveState.toLowerCase()}`}>{icon}{saveLabel}</span>
      </div>
    </footer>
  );
}

/**
 * Selects the visual icon for the current save lifecycle state.
 */
function getSaveIcon(saveState: EditorState['saveState']) {
  switch (saveState) {
    case 'SAVING':
      return <LoaderCircle size={13} className="spin" />;
    case 'SAVED':
      return <CheckCircle2 size={13} />;
    case 'ERROR':
      return <CloudOff size={13} />;
    default:
      return <Cloud size={13} />;
  }
}

/**
 * Selects the Korean label for the current save lifecycle state.
 */
function getSaveLabel(saveState: EditorState['saveState']): string {
  switch (saveState) {
    case 'SAVING': return '저장 중';
    case 'SAVED': return '저장됨';
    case 'ERROR': return '저장 실패';
    default: return '로컬 변경';
  }
}
