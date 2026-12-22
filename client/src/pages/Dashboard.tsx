import axios from "axios";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import Loading from "../components/Loading";
import { api, useApp, type Analysis } from "../context/AppContext";

interface ListResponse {
  success: boolean;
  analyses: Analysis[];
  total: number;
  page: number;
  pages: number;
}

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

const scoreColor = (score: number) => {
  if (score >= 80) return "text-green-700 dark:text-green-400";
  if (score >= 50) return "text-amber-700 dark:text-amber-400";
  return "text-red-700 dark:text-red-400";
};

export default function Dashboard() {
  const { user } = useApp();
  const [analyses, setAnalyses] = useState<Analysis[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    api
      .get<ListResponse>("/api/analysis/list?limit=6")
      .then(({ data }) => {
        if (!active) return;
        setAnalyses(data.analyses);
        setTotal(data.total);
      })
      .catch((error) => {
        if (!active) return;
        const message = axios.isAxiosError(error)
          ? (error.response?.data as { message?: string } | undefined)
              ?.message || "Failed to load dashboard"
          : "Failed to load dashboard";
        toast.error(message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <Loading label="Loading dashboard..." />;
  }

  const firstName = user?.name.trim().split(/\s+/)[0] || "there";
  const completed = analyses.filter((item) => item.status === "completed");
  const averageScore =
    completed.length > 0
      ? Math.round(
          completed.reduce((sum, item) => sum + item.overallScore, 0) /
            completed.length
        )
      : null;

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
            Welcome back, {firstName}
          </h1>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Overview of your recent SEO page audits.
          </p>
        </div>
        <Link
          to="/analyze"
          className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 dark:bg-teal-500 dark:text-stone-950 dark:hover:bg-teal-400"
        >
          Analyze a page
        </Link>
      </div>

      <section className="mt-8 grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-stone-200 bg-white p-6 dark:border-stone-800 dark:bg-stone-900">
          <p className="text-sm font-medium text-stone-600 dark:text-stone-400">
            Analyses run
          </p>
          <p className="mt-2 text-3xl font-bold text-stone-900 dark:text-stone-100">
            {total}
          </p>
        </div>

        <div className="rounded-lg border border-stone-200 bg-white p-6 dark:border-stone-800 dark:bg-stone-900">
          <p className="text-sm font-medium text-stone-600 dark:text-stone-400">
            Average score (latest completed)
          </p>
          <p
            className={`mt-2 text-3xl font-bold ${
              averageScore === null
                ? "text-stone-900 dark:text-stone-100"
                : scoreColor(averageScore)
            }`}
          >
            {averageScore === null ? "-" : averageScore}
          </p>
        </div>
      </section>

      <section className="mt-10">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-100">
            Recent analyses
          </h2>
          {analyses.length > 0 ? (
            <Link
              to="/history"
              className="text-sm font-medium text-teal-700 hover:underline dark:text-teal-400"
            >
              View all
            </Link>
          ) : null}
        </div>

        {analyses.length === 0 ? (
          <div className="mt-4 rounded-lg border border-stone-200 bg-white p-8 text-center dark:border-stone-800 dark:bg-stone-900">
            <p className="text-sm text-stone-600 dark:text-stone-400">
              You have not analyzed any pages yet.
            </p>
            <Link
              to="/analyze"
              className="mt-4 inline-block rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 dark:bg-teal-500 dark:text-stone-950 dark:hover:bg-teal-400"
            >
              Run your first analysis
            </Link>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {analyses.map((item) => (
              <Link
                key={item._id}
                to={`/report/${item._id}`}
                className="block rounded-lg border border-stone-200 bg-white p-5 hover:border-teal-600 dark:border-stone-800 dark:bg-stone-900 dark:hover:border-teal-400"
              >
                <p
                  className="truncate text-sm font-medium text-stone-900 dark:text-stone-100"
                  title={item.url}
                >
                  {item.url}
                </p>
                <div className="mt-3 flex items-center justify-between">
                  {item.status === "completed" ? (
                    <span
                      className={`text-lg font-bold ${scoreColor(item.overallScore)}`}
                    >
                      {item.overallScore} / 100
                    </span>
                  ) : (
                    <span className="rounded bg-stone-100 px-2 py-0.5 text-xs font-medium capitalize text-stone-700 dark:bg-stone-800 dark:text-stone-300">
                      {item.status}
                    </span>
                  )}
                  <span className="text-xs text-stone-500 dark:text-stone-400">
                    {formatDate(item.createdAt)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
