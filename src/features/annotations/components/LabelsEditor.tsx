import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { settingsRepo } from '@/db/repositories/settings.repo';
import {
  DEFAULT_HIGHLIGHT_LABELS,
  type HighlightColor,
  type HighlightLabel,
  type HighlightLabels,
  type HighlightRole,
} from '@/db/types';
import { HIGHLIGHT_COLORS, HIGHLIGHT_ROLES } from '../constants';

interface LabelsEditorProps {
  labels: HighlightLabels;
  onClose: () => void;
}

export function LabelsEditor({ labels, onClose }: LabelsEditorProps) {
  const [draft, setDraft] = useState(labels);

  const edit = (color: HighlightColor, changes: Partial<HighlightLabel>) =>
    setDraft((prev) => ({ ...prev, [color]: { ...prev[color], ...changes } }));

  const save = async () => {
    const next = { ...draft };
    for (const { id } of HIGHLIGHT_COLORS) {
      const name = next[id].name.trim() || DEFAULT_HIGHLIGHT_LABELS[id].name;
      next[id] = { ...next[id], name };
    }
    await settingsRepo.update({ highlightLabels: next });
    toast.success('Etiquetas guardadas.');
    onClose();
  };

  return (
    <div className="space-y-2 border-b bg-muted/30 px-3.5 py-3">
      <p className="text-[11px] text-muted-foreground">
        Nombre de cada color y cómo se usa en el .md y en el resumen. Vale para
        todos tus PDF.
      </p>
      {HIGHLIGHT_COLORS.map((c) => (
        <div key={c.id} className="flex items-center gap-2">
          <span
            className={`size-4 shrink-0 rounded-full border ${c.swatchClass} ${c.borderClass}`}
          />
          <Input
            value={draft[c.id].name}
            maxLength={30}
            onChange={(e) => edit(c.id, { name: e.target.value })}
            aria-label={`Etiqueta del color ${c.label}`}
            className="h-7 min-w-0 flex-1 text-xs"
          />
          <select
            value={draft[c.id].role}
            onChange={(e) =>
              edit(c.id, { role: e.target.value as HighlightRole })
            }
            aria-label={`Función del color ${c.label}`}
            className="h-7 rounded-md border bg-background px-1.5 text-xs"
          >
            {HIGHLIGHT_ROLES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
      ))}
      <div className="flex justify-end gap-1 pt-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mr-auto h-7 px-2 text-xs"
          onClick={() => setDraft(DEFAULT_HIGHLIGHT_LABELS)}
        >
          Restaurar
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={onClose}
        >
          Cancelar
        </Button>
        <Button
          type="button"
          size="sm"
          className="h-7 px-3 text-xs"
          onClick={() => void save()}
        >
          Guardar etiquetas
        </Button>
      </div>
    </div>
  );
}
