function AuthLayout({ title, description, children }) {

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-white">

      <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl sm:p-10">

        {/* Application branding */}
        <div className="mb-8 text-center">

          <p className="text-sm font-bold tracking-[4px] text-indigo-400">
            AUTHLAB
          </p>

          <h1 className="mt-5 text-3xl font-bold">
            {title}
          </h1>

          <p className="mt-2 text-sm text-slate-400">
            {description}
          </p>

        </div>

        {/* Individual page content */}
        {children}

      </section>

    </main>
  );
}

export default AuthLayout;