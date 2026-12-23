import axios from "axios";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import Loading from "../components/Loading";
import ScoreRing, { scoreColor } from "../components/ScoreRing";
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

  const avgCategory = (key: keyof Analysis["categories"]) =>
    Math.round(
      completed.reduce((sum, item) => sum + (item.categories?.[key] ?? 0), 0) /
        completed.length
    );

  const categoryAverages =
    completed.length > 0
      ? [
          { label: "Technical", value: avgCategory("technical") },
          { label: "Content", value: avgCategory("content") },
          { label: "On-page", value: avgCategory("onPage") },
          { label: "Performance", value: avgCategory("performance") },
        ]
      : [];

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-100">
            Welcome back, {firstName}
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Overview of your recent SEO page audits.
          </p>
        </div>
        <Link
          to="/analyze"
          className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-teal-500 dark:text-zinc-950 dark:hover:bg-teal-400 dark:focus-visible:ring-teal-400"
        >
          Analyze a page
        </Link>
      </div>

      {/* Bento top row: stat cards + score overview */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div
          className={`grid gap-4 sm:grid-cols-2 ${
            completed.length > 0 ? "lg:col-span-5" : "lg:col-span-12"
          }`}
        >
          <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
              Analyses run
            </p>
            <p className="mt-3 text-3xl font-bold tabular-nums text-zinc-900 dark:text-zinc-100">
              {total}
            </p>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              {completed.length} of {analyses.length} latest completed
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
              Average score
            </p>
            <p
              className={`mt-3 text-3xl font-bold tabular-nums ${
                averageScore === null
                  ? "text-zinc-900 dark:text-zinc-100"
                  : scoreColor(averageScore)
              }`}
            >
              {averageScore === null ? "-" : averageScore}
            </p>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              Latest completed audits
            </p>
          </div>
        </div>

        {completed.length > 0 ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-6 lg:col-span-7 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                Score overview
              </h2>
              <span className="text-xs text-zinc-600 dark:text-zinc-400">
                Average across {completed.length} completed
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {categoryAverages.map((cat) => (
                <div
                  key={cat.label}
                  className="flex flex-col items-center gap-2 text-center"
                >
                  <ScoreRing
                    value={cat.value}
                    size={72}
                    strokeWidth={6}
                    label={cat.label}
                  />
                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    {cat.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {/* Latest analyses */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Latest analyses
          </h2>
          {analyses.length > 0 ? (
            <Link
              to="/history"
              className="rounded-sm text-sm font-medium text-teal-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-teal-400 dark:focus-visible:ring-teal-400"
            >
              View all
            </Link>
          ) : null}
        </div>

        {analyses.length === 0 ? (
          <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              You have not analyzed any pages yet.
            </p>
            <Link
              to="/analyze"
              className="mt-4 inline-block rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-teal-500 dark:text-zinc-950 dark:hover:bg-teal-400 dark:focus-visible:ring-teal-400"
            >
              Run your first analysis
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {analyses.map((item) => (
              <Link
                key={item._id}
                to={`/report/${item._id}`}
                className="flex items-center gap-4 rounded-xl border border-zinc-200 bg-white p-5 transition-colors hover:border-teal-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-teal-400 dark:focus-visible:ring-teal-400"
              >
                {item.status === "completed" ? (
                  <ScoreRing
                    value={item.overallScore}
                    size={58}
                    strokeWidth={5}
                    label="Overall"
                  />
                ) : (
                  <span className="inline-flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-100 px-1 text-center text-[11px] font-medium capitalize text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                    {item.status}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100"
                    title={item.url}
                  >
                    {item.url}
                  </p>
                  <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                    {formatDate(item.createdAt)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
