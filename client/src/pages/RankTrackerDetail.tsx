import axios from "axios";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Loading from "../components/Loading";
import { api } from "../context/AppContext";
import { DataSourceBadge, type TrackedKeyword } from "./RankTrackerList";

interface DetailResponse {
  success: boolean;
  data: TrackedKeyword;
}

interface TableRow {
  position: number;
  domain: string;
  title: string;
  url?: string;
  snippet: string;
  isTarget: boolean;
}

export default function RankTrackerDetail() {
  const { id } = useParams<{ id: string }>();
  const [record, setRecord] = useState<TrackedKeyword | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    let active = true;

    api
      .get<DetailResponse>(`/api/rank-tracker/${id}`)
      .then(({ data }) => {
        if (!active) return;
        setRecord(data.data);
      })
      .catch((error) => {
        if (!active) return;
        if (axios.isAxiosError(error) && error.response?.status === 404) {
          setNotFound(true);
          return;
        }
        const message = axios.isAxiosError(error)
          ? (error.response?.data as { message?: string } | undefined)
              ?.message || "Failed to load tracked keyword"
          : "Failed to load tracked keyword";
        setErrorMessage(message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return <Loading label="Loading ranking details..." />;
  }

  if (notFound || errorMessage || !record) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-lg border border-zinc-200 bg-white p-8 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-sm text-red-700 dark:text-red-400">
            {notFound
              ? "Tracked keyword not found."
              : errorMessage || "Unable to load tracked keyword."}
          </p>
          <Link
            to="/rank-tracker"
            className="mt-4 inline-block rounded-sm text-sm font-medium text-teal-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-teal-400 dark:focus-visible:ring-teal-400"
          >
            Back to Rank tracker
          </Link>
        </div>
      </main>
    );
  }

  const rows: TableRow[] = (record.competitors || []).map((comp) => ({
    position: comp.position,
    domain: comp.domain,
    title: comp.title,
    url: comp.url,
    snippet: comp.snippet,
    isTarget: false,
  }));

  if (record.targetPosition !== null) {
    if (record.targetResult) {
      rows.push({
        position: record.targetResult.position ?? record.targetPosition,
        domain: record.targetDomain,
        title: record.targetResult.title || "Your site",
        url: record.targetResult.url,
        snippet: record.targetResult.snippet || "-",
        isTarget: true,
      });
    } else {
      rows.push({
        position: record.targetPosition,
        domain: record.targetDomain,
        title: "Your site",
        snippet: "-",
        isTarget: true,
      });
    }
  }

  rows.sort((a, b) => a.position - b.position);

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/rank-tracker"
            className="rounded-sm text-sm font-medium text-teal-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-teal-400 dark:focus-visible:ring-teal-400"
          >
            Back to Rank tracker
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
              {record.keyword}
            </h1>
            <DataSourceBadge
              dataSource={record.dataSource}
              fallbackReason={record.fallbackReason}
            />
          </div>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Domain: {record.targetDomain}
          </p>
          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
            Last checked: {new Date(record.lastChecked).toLocaleString()}
          </p>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white px-6 py-4 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
            Your position
          </p>
          <p className="mt-1 text-2xl font-bold text-teal-700 dark:text-teal-400">
            {record.targetPosition === null
              ? "Not in top 20"
              : `#${record.targetPosition}`}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
            <tr>
              <th className="px-4 py-3">Position</th>
              <th className="px-4 py-3">Domain</th>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Snippet</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {rows.map((row) => (
              <tr
                key={`${row.position}-${row.domain}`}
                className={
                  row.isTarget
                    ? "bg-teal-50 dark:bg-teal-950/60"
                    : "bg-white dark:bg-zinc-900"
                }
              >
                <td className="px-4 py-3 font-semibold text-zinc-900 dark:text-zinc-100">
                  #{row.position}
                </td>
                <td className="px-4 py-3 font-medium text-zinc-800 dark:text-zinc-200">
                  {row.domain}
                </td>
                <td className="px-4 py-3 text-zinc-800 dark:text-zinc-200">
                  {row.url && row.isTarget ? (
                    <a
                      href={row.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-teal-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-teal-400 dark:focus-visible:ring-teal-400"
                    >
                      {row.title}
                    </a>
                  ) : (
                    row.title
                  )}
                </td>
                <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                  {row.snippet}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
