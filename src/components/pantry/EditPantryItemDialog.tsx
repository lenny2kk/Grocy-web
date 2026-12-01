import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { Notice } from '../ui/Notice';
import { UNITS } from '../../lib/units';

export interface EditablePantryItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  minQuantity: number;
}

interface Props {
  item: EditablePantryItem | null;
  onClose: () => void;
  onSave: (id: string, data: Omit<EditablePantryItem, 'id'>) => Promise<void>;
}

/** Edycja nazwy, stanu, jednostki i progu ostrzeżenia produktu w spiżarni. */
export const EditPantryItemDialog: React.FC<Props> = ({ item, onClose, onSave }) => {
  return (
    <Dialog open={!!item} onClose={onClose} title="Edytuj produkt">
      {/* key wymusza świeży formularz dla każdego produktu */}
      {item && <EditForm key={item.id} item={item} onClose={onClose} onSave={onSave} />}
    </Dialog>
  );
};

const EditForm: React.FC<{ item: EditablePantryItem } & Omit<Props, 'item'>> = ({ item, onClose, onSave }) => {
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(String(item.quantity));
  const [unit, setUnit] = useState(item.unit);
  const [minQuantity, setMinQuantity] = useState(String(item.minQuantity ?? 0));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const units: string[] = (UNITS as readonly string[]).includes(item.unit) ? [...UNITS] : [item.unit, ...UNITS];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    const q = parseFloat(quantity.replace(',', '.'));
    const m = parseFloat(minQuantity.replace(',', '.'));
    if (!n) return setError('Nazwa produktu jest wymagana.');
    if (isNaN(q) || q < 0) return setError('Ilość musi być liczbą nieujemną.');
    setError(null);
    setSaving(true);
    try {
      await onSave(item.id, { name: n, quantity: q, unit, minQuantity: isNaN(m) || m < 0 ? 0 : m });
      onClose();
    } catch (err) {
      setError(`Nie udało się zapisać zmian: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {error && <Notice tone="error" compact>{error}</Notice>}
      <div>
        <label htmlFor="edit-name" className="field-label">
          Nazwa
        </label>
        <input id="edit-name" className="field" value={name} onChange={(e) => setName(e.target.value)} required />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="edit-qty" className="field-label">
            Stan
          </label>
          <input
            id="edit-qty"
            className="field"
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
          />
        </div>
        <div>
          <label htmlFor="edit-unit" className="field-label">
            Jednostka
          </label>
          <select id="edit-unit" className="field" value={unit} onChange={(e) => setUnit(e.target.value)}>
            {units.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="edit-min" className="field-label">
          Ostrzegaj poniżej
        </label>
        <input
          id="edit-min"
          className="field"
          type="number"
          inputMode="decimal"
          step="any"
          min="0"
          value={minQuantity}
          onChange={(e) => setMinQuantity(e.target.value)}
        />
      </div>
      <div className="grid grid-cols-2 gap-2 pt-2">
        <button type="button" onClick={onClose} className="btn-secondary" disabled={saving}>
          Anuluj
        </button>
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Zapisywanie" /> : 'Zapisz zmiany'}
        </button>
      </div>
    </form>
  );
};
