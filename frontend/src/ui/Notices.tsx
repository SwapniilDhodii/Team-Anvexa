interface NoticesProps {
  notices: string[];
}

export function Notices({ notices }: NoticesProps) {
  if (notices.length === 0) {
    return null;
  }

  return (
    <section className="notices-box" aria-label="Review notices">
      <h3 className="notices-heading">Notices</h3>
      <ul className="notices-list">
        {notices.map((notice) => (
          <li key={notice}>{notice}</li>
        ))}
      </ul>
    </section>
  );
}
