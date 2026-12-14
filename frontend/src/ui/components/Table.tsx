import type { ReactNode } from "react";

export interface TableColumn {
  key: string;
  label: string;
}

interface TableProps<T> {
  caption: string;
  columns: TableColumn[];
  rows: T[];
  getRowKey: (row: T) => string;
  renderCells: (row: T) => ReactNode[];
  renderMobileCard?: (row: T) => ReactNode;
  emptyState?: ReactNode;
}

/**
 * Accessible responsive table (`Section 4` / `Section 9`):
 * uses `<caption>` and `<th scope="col">`, includes a mobile swipe hint on `< 640px`,
 * and optionally switches cleanly to stacked cards below `640px`.
 */
export function Table<T>({
  caption,
  columns,
  rows,
  getRowKey,
  renderCells,
  renderMobileCard,
  emptyState
}: TableProps<T>) {
  if (rows.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  return (
    <div className="br-table-root">
      <div className={renderMobileCard ? "br-table-desktop-wrap" : undefined}>
        {!renderMobileCard && (
          <p className="br-table-swipe-hint">Swipe table horizontally to see all columns</p>
        )}
        <div
          className="br-table-scroll"
          role="region"
          aria-label={caption}
          tabIndex={0}
        >
          <table className="br-table">
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr>
                {columns.map((col) => (
                  <th key={col.key} scope="col">
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const cells = renderCells(row);
                return (
                  <tr key={getRowKey(row)}>
                    {columns.map((col, idx) => (
                      <td key={col.key}>{cells[idx]}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {renderMobileCard && (
        <div className="br-table-mobile-cards">
          {rows.map((row) => (
            <div key={getRowKey(row)}>{renderMobileCard(row)}</div>
          ))}
        </div>
      )}
    </div>
  );
}
