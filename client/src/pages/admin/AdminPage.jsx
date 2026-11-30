import { useEffect, useState } from "react";
import { Link } from "react-router";

import { api } from "../../lib/api.js";
import { useAuth } from "../../context/useAuth.js";

function AdminPage() {
  const { clearSession } = useAuth();

  const [adminOverview, setAdminOverview] = useState(null);

  const [isLoadingAdminOverview, setIsLoadingAdminOverview] =
    useState(true);

  const [adminError, setAdminError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadAdminOverview() {
      setIsLoadingAdminOverview(true);
      setAdminError("");

      try {
        const response = await api.get(
          "/api/admin/overview",
          {
            signal: controller.signal,
          }
        );

        setAdminOverview(response.data);
      } catch (error) {
        if (error.code === "ERR_CANCELED") {
          return;
        }

        if (error.response?.status === 401) {
          clearSession();
          return;
        }

        setAdminError(
          error.response?.data?.message ||
          "Unable to load admin information."
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingAdminOverview(false);
        }
      }
    }

    loadAdminOverview();

    return () => controller.abort();
  }, [clearSession]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-white">

      <section className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl sm:p-10">

        <div className="flex items-center justify-between gap-4">

          <div>
            <p className="text-sm font-bold tracking-[4px] text-indigo-400">
              AUTHLAB
            </p>

            <h1 className="mt-5 text-3xl font-bold">
              Admin Overview
            </h1>

            <p className="mt-2 text-sm text-slate-400">
              Restricted administrative resource
            </p>
          </div>

          <span className="rounded-lg bg-purple-900 p-3 text-xl">
            🛡️
          </span>

        </div>

        <div className="mt-8 rounded-xl border border-purple-800 bg-purple-950/30 p-6">

          {isLoadingAdminOverview && (
            <p className="text-sm text-slate-400">
              Loading admin information...
            </p>
          )}

          {adminError && (
            <p
              role="alert"
              className="text-sm text-red-400"
            >
              {adminError}
            </p>
          )}

          {adminOverview && (
            <div>

              <p className="text-sm text-slate-400">
                Total registered users
              </p>

              <p className="mt-2 text-5xl font-bold text-white">
                {adminOverview.statistics.totalUsers}
              </p>

              <p className="mt-3 text-xs text-purple-400">
                Retrieved from the protected Express API.
              </p>

            </div>
          )}

        </div>

        <Link
          to="/dashboard"
          className="mt-8 inline-flex rounded-lg border border-slate-700 bg-slate-800 px-5 py-3 font-semibold text-slate-200 transition hover:bg-slate-700"
        >
          Back to Dashboard
        </Link>

      </section>

    </main>
  );
}

export default AdminPage;