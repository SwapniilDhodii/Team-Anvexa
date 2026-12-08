import { useEffect, useState } from "react";
import type { Item, Label } from "../engine/types";
import { ItemCard } from "./ItemCard";

interface ReviewListProps {
  items: Item[];
  selectedItemId: string | null;
  onSelectItem: (itemId: string) => void;
  onUpdateItem: (updated: Item) => void;
  onDismissItem: (itemId: string) => void;
  onRestoreItem: (itemId: string) => void;
}

type FilterOption = "all" | Label;

const GROUPS: Array<{ label: Label; heading: string }> = [
  { label: "confirmed", heading: "Confirmed" },
  { label: "unclear", heading: "Unclear" },
  { label: "missing", heading: "Missing" }
];

export function ReviewList({
  items,
  selectedItemId,
  onSelectItem,
  onUpdateItem,
  onDismissItem,
  onRestoreItem
}: ReviewListProps) {
  const [filter, setFilter] = useState<FilterOption>("all");

  // Ensure clicking a highlight in the left pane reveals its item even if filtered.
  useEffect(() => {
    if (!selectedItemId) {
      return;
    }
    const target = items.find((i) => i.id === selectedItemId);
    if (target && filter !== "all" && target.label !== filter) {
      setFilter("all");
    }
  }, [selectedItemId, items, filter]);

  const activeItems = items.filter((item) => !item.dismissed);
  const dismissedItems = items.filter((item) => item.dismissed);

  const counts = {
    all: activeItems.length,
    confirmed: activeItems.filter((i) => i.label === "confirmed").length,
    unclear: activeItems.filter((i) => i.label === "unclear").length,
    missing: activeItems.filter((i) => i.label === "missing").length
  };

  const visibleGroups =
    filter === "all" ? GROUPS : GROUPS.filter((g) => g.label === filter);

  return (
    <section className="review-list" aria-labelledby="review-heading">
      <div className="review-toolbar">
        <h2 id="review-heading" className="panel-title">
          Point-by-point review
        </h2>

        <div className="filter-pills" role="group" aria-label="Filter review items">
          <button
            type="button"
            className={`filter-pill ${filter === "all" ? "is-active" : ""}`}
            aria-pressed={filter === "all"}
            onClick={() => setFilter("all")}
          >
            All ({counts.all})
          </button>
          <button
            type="button"
            className={`filter-pill ${filter === "confirmed" ? "is-active" : ""}`}
            aria-pressed={filter === "confirmed"}
            onClick={() => setFilter("confirmed")}
          >
            Confirmed ({counts.confirmed})
          </button>
          <button
            type="button"
            className={`filter-pill ${filter === "unclear" ? "is-active" : ""}`}
            aria-pressed={filter === "unclear"}
            onClick={() => setFilter("unclear")}
          >
            Unclear ({counts.unclear})
          </button>
          <button
            type="button"
            className={`filter-pill ${filter === "missing" ? "is-active" : ""}`}
            aria-pressed={filter === "missing"}
            onClick={() => setFilter("missing")}
          >
            Missing ({counts.missing})
          </button>
        </div>
      </div>

      {visibleGroups.map((group) => {
        const groupItems = activeItems.filter((item) => item.label === group.label);
        if (groupItems.length === 0) {
          return null;
        }
        return (
          <div key={group.label} className="review-group">
            <h3 className="group-heading">
              {group.heading} ({groupItems.length})
            </h3>
            <div className="group-cards">
              {groupItems.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  isSelected={item.id === selectedItemId}
                  onSelect={onSelectItem}
                  onUpdate={onUpdateItem}
                  onDismiss={onDismissItem}
                />
              ))}
            </div>
          </div>
        );
      })}

      {dismissedItems.length > 0 && (
        <details className="dismissed-drawer">
          <summary>Dismissed items ({dismissedItems.length})</summary>
          <ul className="dismissed-list">
            {dismissedItems.map((item) => (
              <li key={item.id} className="dismissed-row">
                <span>
                  {item.decision}: {item.title}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onRestoreItem(item.id)}
                >
                  Restore
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
