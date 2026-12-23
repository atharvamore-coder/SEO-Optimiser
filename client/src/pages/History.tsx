import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import Loading from "../components/Loading";
import { scoreColor } from "../components/ScoreRing";
import { api, type Analysis } from "../context/AppContext";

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

export default function History() {
  const [analyses, setAnalyses] = useState<Analysis[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchHistory = useCallback(async (targetPage: number) => {
    setLoading(true);
    try {
      const { data } = await api.get<ListResponse>(
        `/api/analysis/list?page=${targetPage}&limit=12`
      );
      setAnalyses(data.analyses);
      setTotal(data.total);
      setPages(data.pages);
    } catch (error) {
      const message = axios.isAxiosError(error)
        ? (error.response?.data as { message?: string } | undefined)?.message ||
          "Failed to load history"
        : "Failed to load history";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchHistory(page);
  }, [fetchHistory, page]);

  const handleDelete = async (analysisId: string) => {
    if (!window.confirm("Delete this analysis report?")) {
      return;
    }

    setDeletingId(analysisId);
    try {
      await api.delete(`/api/analysis/${analysisId}`);
      toast.success("Analysis deleted");

      const remaining = analyses.filter((item) => item._id !== analysisId);
      if (remaining.length === 0 && page > 1) {
        setPage((prev) => prev - 1);
      } else {
        await fetchHistory(page);
      }
    } catch (error) {
      const message = axios.isAxiosError(error)
        ? (error.response?.data as { message?: string } | undefined)?.message ||
          "Failed to delete analysis"
        : "Failed to delete analysis";
      toast.error(message);
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) {
    return <Loading label="Loading history..." />;
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            Analysis history
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {total} total report{total === 1 ? "" : "s"}.
          </p>
        </div>
        <Link
          to="/analyze"
          className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-teal-500 dark:text-zinc-950 dark:hover:bg-teal-400 dark:focus-visible:ring-teal-400"
        >
          Analyze a page
        </Link>
      </div>

      {analyses.length === 0 ? (
        <div className="mt-8 rounded-lg border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            No analyses found yet.
          </p>
          <Link
            to="/analyze"
            className="mt-4 inline-block rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-teal-500 dark:text-zinc-950 dark:hover:bg-teal-400 dark:focus-visible:ring-teal-400"
          >
            Analyze your first page
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {analyses.map((item) => (
              <div
                key={item._id}
                className="flex flex-col justify-between rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div>
                  <p
                    className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100"
                    title={item.url}
                  >
                    {item.url}
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    {item.status === "completed" ? (
                      <span
                        className={`text-lg font-bold tabular-nums ${scoreColor(item.overallScore)}`}
                      >
                        {item.overallScore} / 100
                      </span>
                    ) : (
                      <span className="rounded bg-zinc-100 px-2 py-0.5 text-xs font-medium capitalize text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                        {item.status}
                      </span>
                    )}
                    <span className="text-xs text-zinc-600 dark:text-zinc-400">
                      {formatDate(item.createdAt)}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                  <Link
                    to={`/report/${item._id}`}
                    className="rounded-sm text-sm font-medium text-teal-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-teal-400 dark:focus-visible:ring-teal-400"
                  >
                    View report
                  </Link>
                  <button
                    type="button"
                    disabled={deletingId === item._id}
                    onClick={() => handleDelete(item._id)}
                    className="rounded-sm text-sm font-medium text-red-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 disabled:opacity-50 dark:text-red-400 dark:focus-visible:ring-red-400"
                  >
                    {deletingId === item._id ? "Deleting..." : "Delete"}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 flex items-center justify-between">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:focus-visible:ring-teal-400"
            >
              Previous
            </button>
            <span className="text-sm text-zinc-600 dark:text-zinc-400">
              Page {page} of {pages}
            </span>
            <button
              type="button"
              disabled={page >= pages}
              onClick={() => setPage((prev) => prev + 1)}
              className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:focus-visible:ring-teal-400"
            >
              Next
            </button>
          </div>
        </>
      )}
    </main>
  );
}
