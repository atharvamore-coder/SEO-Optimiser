import axios from "axios";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import Loading from "../components/Loading";
import { api } from "../context/AppContext";

export type DataSource = "simulated" | "live";

export type FallbackReason =
  | "not_configured"
  | "quota_exceeded"
  | "provider_error"
  | null;

export interface Competitor {
  position: number;
  url: string;
  domain: string;
  title: string;
  snippet: string;
}

export interface TargetResult {
  position: number;
  url: string;
  title: string;
  snippet: string;
}

export interface TrackedKeyword {
  _id: string;
  keyword: string;
  targetDomain: string;
  targetPosition: number | null;
  targetResult?: TargetResult | null;
  competitors?: Competitor[];
  dataSource: DataSource;
  fallbackReason?: FallbackReason;
  lastChecked: string;
}

interface ListResponse {
  success: boolean;
  data: TrackedKeyword[];
}

interface TrackResponse {
  success: boolean;
  data: TrackedKeyword;
  cached?: boolean;
  stale?: boolean;
  warning?: string;
}

const FALLBACK_LABELS: Record<Exclude<FallbackReason, null>, string> = {
  not_configured: "live search is not set up",
  quota_exceeded: "search quota reached",
  provider_error: "live search is unavailable right now",
};

export function DataSourceBadge({
  dataSource,
  fallbackReason,
}: {
  dataSource: DataSource;
  fallbackReason?: FallbackReason;
}) {
  if (dataSource === "live") {
    return (
      <span className="inline-flex items-center rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800 dark:bg-green-950 dark:text-green-300">
        Live Google data
      </span>
    );
  }

  const reasonLabel = fallbackReason ? FALLBACK_LABELS[fallbackReason] : "";
  return (
    <span className="inline-flex flex-wrap items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-300">
      Simulated data
      {reasonLabel ? (
        <span className="ml-1 font-normal opacity-90">- {reasonLabel}</span>
      ) : null}
    </span>
  );
}

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

const getErrorMessage = (error: unknown, fallback: string) => {
  if (axios.isAxiosError(error)) {
    if (!error.response) return "Cannot reach the server";
    return (
      (error.response.data as { message?: string } | undefined)?.message ||
      fallback
    );
  }
  return fallback;
};

export default function RankTrackerList() {
  const [items, setItems] = useState<TrackedKeyword[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [targetDomain, setTargetDomain] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    try {
      const { data } = await api.get<ListResponse>("/api/rank-tracker/list");
      setItems(data.data);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to load tracked keywords"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await api.post<TrackResponse>(
        "/api/rank-tracker/track",
        {
          keyword: keyword.trim(),
          targetDomain: targetDomain.trim(),
        }
      );

      if (data.stale) {
        toast(
          data.warning ||
            "Live data could not be refreshed; showing the last live result"
        );
      } else if (data.cached) {
        toast("Showing recent result");
      } else {
        toast.success("Keyword rank updated");
      }

      setKeyword("");
      setTargetDomain("");
      await loadList();
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to track keyword"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Remove this tracked keyword?")) {
      return;
    }

    setDeletingId(id);
    try {
      await api.delete(`/api/rank-tracker/${id}`);
      toast.success("Tracked keyword deleted");
      setItems((prev) => prev.filter((item) => item._id !== id));
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to delete tracked keyword"));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
      <div className="rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
          Rank tracker
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Track a keyword and domain pair to inspect its ranking position and
          competitor landscape.
        </p>

        <form
          onSubmit={handleSubmit}
          className="mt-6 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        >
          <div>
            <label
              htmlFor="keyword"
              className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Keyword
            </label>
            <input
              id="keyword"
              type="text"
              required
              disabled={submitting}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="technical seo audit"
              className="mt-1 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-500 focus:border-teal-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600/30 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:border-teal-400 dark:focus-visible:ring-teal-400/30"
            />
          </div>

          <div>
            <label
              htmlFor="targetDomain"
              className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Your domain
            </label>
            <input
              id="targetDomain"
              type="text"
              required
              disabled={submitting}
              value={targetDomain}
              onChange={(e) => setTargetDomain(e.target.value)}
              placeholder="example.com"
              className="mt-1 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-500 focus:border-teal-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600/30 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:focus:border-teal-400 dark:focus-visible:ring-teal-400/30"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-teal-600 px-5 py-2 text-sm font-medium text-white hover:bg-teal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-teal-500 dark:text-zinc-950 dark:hover:bg-teal-400 dark:focus-visible:ring-teal-400"
          >
            {submitting ? "Tracking..." : "Track"}
          </button>
        </form>
      </div>

      <section className="space-y-4">
        {loading ? (
          <Loading label="Loading tracked keywords..." />
        ) : items.length === 0 ? (
          <div className="rounded-lg border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              No keywords tracked yet. Add a keyword and domain above to get
              started.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
            {items.map((item) => (
              <div
                key={item._id}
                className="flex flex-wrap items-center gap-2 hover:bg-zinc-50 sm:flex-nowrap sm:gap-4 dark:hover:bg-zinc-800/50"
              >
                <Link
                  to={`/rank-tracker/${item._id}`}
                  className="grid min-w-0 flex-1 grid-cols-1 gap-2 px-5 py-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 sm:grid-cols-[1.5fr_1.2fr_2fr_auto] sm:items-center dark:focus-visible:ring-teal-400"
                >
                  <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                    {item.keyword}
                  </span>
                  <span className="truncate text-sm text-zinc-600 dark:text-zinc-400">
                    {item.targetDomain}
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-teal-700 dark:text-teal-400">
                      {item.targetPosition === null
                        ? "Not in top 20"
                        : `#${item.targetPosition}`}
                    </span>
                    <DataSourceBadge
                      dataSource={item.dataSource}
                      fallbackReason={item.fallbackReason}
                    />
                  </span>
                  <span className="text-xs text-zinc-600 dark:text-zinc-400">
                    {formatDate(item.lastChecked)}
                  </span>
                </Link>

                <div className="px-4 pb-3 sm:py-0 sm:pl-0">
                  <button
                    type="button"
                    disabled={deletingId === item._id}
                    onClick={() => void handleDelete(item._id)}
                    className="rounded-md px-2.5 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/50 dark:focus-visible:ring-red-400"
                  >
                    {deletingId === item._id ? "Deleting..." : "Delete"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
