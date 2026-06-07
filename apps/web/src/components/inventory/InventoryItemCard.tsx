import { useState } from 'react';
import type { ClientInventoryItem } from '../../types/room.types';

interface Props {
  item: ClientInventoryItem;
  onPlace: (item: ClientInventoryItem) => void;
}

export function InventoryItemCard({ item, onPlace }: Props) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = Boolean(item.spritePath) && !imageFailed;
  const canPlace = item.quantity > 0;

  return (
    <article className="inventory-card">
      <div className="inventory-card-top">
        <div className="inventory-preview pixel-inset" aria-hidden="true">
          {showImage ? (
            <img
              src={item.spritePath}
              alt=""
              onError={() => setImageFailed(true)}
            />
          ) : (
            <div className="inventory-preview-fallback">
              <span>{item.catalogCode.slice(0, 2).toUpperCase()}</span>
            </div>
          )}
        </div>
        <span className="inventory-qty">x{item.quantity}</span>
      </div>

      <h3 className="inventory-card-name">{item.name}</h3>

      <div className="inventory-meta">{item.width}x{item.height}</div>

      <div className="inventory-badges">
        {item.canSit && <span className="inventory-badge">SEAT</span>}
        {item.canWalk && <span className="inventory-badge">WALKABLE</span>}
        {item.canStack && <span className="inventory-badge">STACK</span>}
        {item.blocksMovement && <span className="inventory-badge">BLOCKS</span>}
      </div>

      {canPlace ? (
        <button
          className="inventory-place-btn"
          type="button"
          onClick={() => onPlace(item)}
        >
          Place
        </button>
      ) : (
        <button
          className="inventory-place-disabled"
          type="button"
          disabled
          title="No stock available"
        >
          Out of stock
        </button>
      )}
    </article>
  );
}
