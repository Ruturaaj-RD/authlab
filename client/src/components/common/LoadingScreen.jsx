function LoadingScreen() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 text-white">

      <div className="text-center">

        <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-slate-700 border-t-indigo-500" />

        <p className="text-sm text-slate-400">
          Checking your authentication...
        </p>

      </div>

    </main>
  );
}

export default LoadingScreen;