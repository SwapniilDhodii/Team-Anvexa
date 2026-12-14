interface LiveRegionProps {
  message: string;
}

/**
 * Polite ARIA live region announcing workflow updates, copy confirmations, and undo actions.
 */
export function LiveRegion({ message }: LiveRegionProps) {
  return (
    <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {message}
    </div>
  );
}
