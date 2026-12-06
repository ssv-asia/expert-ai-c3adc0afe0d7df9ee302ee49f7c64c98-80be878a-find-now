// Native builds: the cut-out editor is web-only for now.
import type { CutoutWork } from '@/lib/ml';

export type CutoutEditorProps = {
  work: CutoutWork;
  saving: boolean;
  onSave: (alpha: Uint8ClampedArray) => void;
  onReset: () => void;
  onUseOriginal: () => void;
};

export function CutoutEditor(_props: CutoutEditorProps) {
  return null;
}
