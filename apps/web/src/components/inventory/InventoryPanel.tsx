import type { ClientInventoryItem } from '../../types/room.types';
import { InventoryItemCard } from './InventoryItemCard';

interface Props {
  items: ClientInventoryItem[];
  open: boolean;
  onClose: () => void;
  onPlace: (item: ClientInventoryItem) => void;
}

export function InventoryPanel({ items, open, onClose, onPlace }: Props) {
  if (!open) return null;

  return (
    <aside className="inventory-panel pixel-window" aria-label="Inventory">
      <div className="inventory-header">
        <h2>Inventory</h2>
        <button className="btn-secondary inventory-close" type="button" onClick={onClose}>
          Close
        </button>
      </div>

      {items.length === 0 ? (
        <div className="inventory-empty">Empty</div>
      ) : (
        <div className="inventory-grid">
          {items.map((item) => (
            <InventoryItemCard key={item.catalogCode} item={item} onPlace={onPlace} />
          ))}
        </div>
      )}
    </aside>
  );
}
