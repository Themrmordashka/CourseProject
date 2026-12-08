export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <p className="mb-6 text-center text-sm font-semibold uppercase tracking-wide text-sky-800">Volunteer Management System</p>
      <div className="card p-6">{children}</div>
    </main>
  );
}
