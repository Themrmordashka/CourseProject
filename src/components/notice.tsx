// Result message passed back through the URL (?message= or ?error=) after a form action redirects.
export function Notice({ message, error }: { message?: string | string[]; error?: string | string[] }) {
  if (error) return <p role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{String(error)}</p>;
  if (message) return <p role="status" className="mb-4 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{String(message)}</p>;
  return null;
}
