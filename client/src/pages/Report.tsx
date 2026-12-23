import axios from "axios";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Link, useParams } from "react-router-dom";
import Loading from "../components/Loading";
import ScoreRing from "../components/ScoreRing";
import { api, type Analysis, type Issue } from "../context/AppContext";

interface ReportResponse {
  success: boolean;
  analysis: Analysis;
}

const CATEGORY_ORDER = ["technical", "content", "onPage", "performance"] as const;

const CATEGORY_LABELS: Record<string, string> = {
  technical: "Technical",
  content: "Content",
  onPage: "On-page",
  performance: "Performance",
};

const SEVERITY_RANK: Record<Issue["severity"], number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

const severityCardClass = (severity: Issue["severity"]) => {
  switch (severity) {
    case "critical":
      return "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30";
    case "warning":
      return "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30";
    default:
      return "border-sky-200 bg-sky-50 dark:border-sky-900 dark:bg-sky-950/30";
  }
};

const severityBadgeClass = (severity: Issue["severity"]) => {
  switch (severity) {
    case "critical":
      return "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300";
    case "warning":
      return "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300";
    default:
      return "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300";
  }
};

const displayValue = (value?: string) =>
  value && value.trim() ? value : "Not set";

function ChevronIcon() {
  return (
    <svg
      className="h-4 w-4 shrink-0 text-zinc-500 transition-transform group-open:rotate-180 motion-reduce:transition-none dark:text-zinc-400"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 7.5 10 12.5 15 7.5" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      className="h-4 w-4 shrink-0"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 10.5 8 14l7.5-8" />
    </svg>
  );
}

export default function Report() {
  const { id } = useParams<{ id: string }>();
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      setErrorMessage("Missing analysis ID");
      setLoading(false);
      return;
    }

    let active = true;
    let intervalId: number | null = null;

    const stopPolling = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const fetchReport = async () => {
      try {
        const { data } = await api.get<ReportResponse>(`/api/analysis/${id}`);
        if (!active) return;

        setAnalysis(data.analysis);
        setErrorMessage(null);
        setLoading(false);

        if (
          data.analysis.status === "completed" ||
          data.analysis.status === "failed"
        ) {
          stopPolling();
        }
      } catch (error) {
        if (!active) return;
        stopPolling();
        setLoading(false);
        const message = axios.isAxiosError(error)
          ? (error.response?.data as { message?: string } | undefined)
              ?.message || "Failed to load report"
          : "Failed to load report";
        setErrorMessage(message);
        toast.error(message);
      }
    };

    intervalId = window.setInterval(fetchReport, 2000);
    void fetchReport();

    return () => {
      active = false;
      stopPolling();
    };
  }, [id]);

  if (loading) {
    return <Loading label="Loading report..." />;
  }

  if (errorMessage || !analysis) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-zinc-200 bg-white p-8 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-sm text-red-700 dark:text-red-400">
            {errorMessage || "Report not found"}
          </p>
          <Link
            to="/dashboard"
            className="mt-4 inline-block rounded-sm text-sm font-medium text-teal-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-teal-400 dark:focus-visible:ring-teal-400"
          >
            Back to Dashboard
          </Link>
        </div>
      </main>
    );
  }

  if (analysis.status !== "completed" && analysis.status !== "failed") {
    return <Loading label={`Analysis status: ${analysis.status}...`} />;
  }

  if (analysis.status === "failed") {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-zinc-200 bg-white p-8 dark:border-zinc-800 dark:bg-zinc-900">
          <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            Analysis failed
          </h1>
          <p className="mt-2 break-all text-sm text-zinc-600 dark:text-zinc-400">
            {analysis.url}
          </p>
          <p className="mt-4 text-sm text-red-700 dark:text-red-400">
            {analysis.error || "Unable to complete analysis."}
          </p>
          <Link
            to="/analyze"
            className="mt-6 inline-block rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-teal-500 dark:text-zinc-950 dark:hover:bg-teal-400 dark:focus-visible:ring-teal-400"
          >
            Try another URL
          </Link>
        </div>
      </main>
    );
  }

  const meta = analysis.metadata;
  const headings = analysis.headings;
  const links = analysis.links;
  const images = analysis.images;
  const issues = analysis.issues || [];
  const keywords = analysis.keywords || [];

  const categoryCards = [
    { key: "technical", label: "Technical", value: analysis.categories.technical },
    { key: "content", label: "Content", value: analysis.categories.content },
    { key: "onPage", label: "On-page", value: analysis.categories.onPage },
    { key: "performance", label: "Performance", value: analysis.categories.performance },
  ];

  // Group issues by category with the four known groups always rendered in order
  const groupedIssues = new Map<string, Issue[]>();
  for (const key of CATEGORY_ORDER) {
    groupedIssues.set(key, []);
  }
  const otherIssues: Issue[] = [];
  for (const issue of issues) {
    if (groupedIssues.has(issue.category)) {
      groupedIssues.get(issue.category)!.push(issue);
    } else {
      otherIssues.push(issue);
    }
  }

  const issueGroups: Array<{ key: string; label: string; items: Issue[] }> =
    CATEGORY_ORDER.map((key) => ({
      key,
      label: CATEGORY_LABELS[key],
      items: (groupedIssues.get(key) || []).sort(
        (a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]
      ),
    }));

  if (otherIssues.length > 0) {
    issueGroups.push({
      key: "other",
      label: "Other",
      items: otherIssues.sort(
        (a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]
      ),
    });
  }

  const metaRows = [
    { label: "Title", value: meta?.title },
    { label: "Description", value: meta?.description },
    { label: "Canonical", value: meta?.canonical },
    { label: "Robots", value: meta?.robots },
    { label: "Language", value: meta?.language },
    { label: "Viewport", value: meta?.viewport },
    { label: "Charset", value: meta?.charset },
  ];

  const ogRows = [
    { label: "og:title", value: meta?.openGraph?.title },
    { label: "og:description", value: meta?.openGraph?.description },
    { label: "og:image", value: meta?.openGraph?.image },
    { label: "og:url", value: meta?.openGraph?.url },
    { label: "og:type", value: meta?.openGraph?.type },
  ];

  const twitterRows = [
    { label: "twitter:card", value: meta?.twitter?.card },
    { label: "twitter:title", value: meta?.twitter?.title },
    { label: "twitter:description", value: meta?.twitter?.description },
    { label: "twitter:image", value: meta?.twitter?.image },
  ];

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link
            to="/history"
            className="rounded-sm text-sm font-medium text-teal-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-teal-400 dark:focus-visible:ring-teal-400"
          >
            Back to history
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-100">
            SEO Report
          </h1>
          <p className="mt-1 break-all text-sm text-zinc-700 dark:text-zinc-300">
            {analysis.url}
          </p>
          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
            Analyzed {new Date(analysis.createdAt).toLocaleString()}
          </p>
        </div>
        <Link
          to="/analyze"
          className="rounded-md bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-teal-500 dark:text-zinc-950 dark:hover:bg-teal-400 dark:focus-visible:ring-teal-400"
        >
          New analysis
        </Link>
      </div>

      {/* Bento score grid */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-200 bg-white p-8 text-center lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
            Overall score
          </p>
          <div className="mt-4">
            <ScoreRing
              value={analysis.overallScore}
              size={140}
              strokeWidth={10}
              label="Overall"
            />
          </div>
          <p className="mt-4 text-xs text-zinc-600 dark:text-zinc-400">
            {issues.length} issue{issues.length === 1 ? "" : "s"} detected across
            4 categories
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
          {categoryCards.map((cat) => (
            <div
              key={cat.key}
              className="flex items-center justify-between gap-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div>
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {cat.label}
                </p>
                <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                  Category score
                </p>
              </div>
              <ScoreRing
                value={cat.value}
                size={76}
                strokeWidth={7}
                label={cat.label}
              />
            </div>
          ))}
        </div>
      </section>

      {/* Compact stats strip */}
      <section className="grid grid-cols-2 gap-3 rounded-xl border border-zinc-200 bg-white p-5 sm:grid-cols-3 lg:grid-cols-5 dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
            Load time
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
            {analysis.loadTime ?? 0} ms
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
            Page size
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
            {((analysis.pageSize ?? 0) / 1024).toFixed(1)} KB
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
            Word count
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
            {analysis.wordCount ?? 0}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
            Links
          </p>
          <p className="mt-1 text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
            {links?.total ?? 0} total
          </p>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            {links?.internal ?? 0} internal, {links?.external ?? 0} external
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
            Images
          </p>
          <p className="mt-1 text-sm font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
            {images?.total ?? 0} total
          </p>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            {images?.withoutAlt ?? 0} missing alt
          </p>
        </div>
      </section>

      {/* Issues grouped by category */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
          Issues ({issues.length})
        </h2>

        <div className="space-y-3">
          {issueGroups.map((group) => {
            if (group.items.length === 0) {
              return (
                <div
                  key={group.key}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-5 py-4 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {group.label}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-green-700 dark:text-green-400">
                    <CheckIcon />
                    No issues found
                  </span>
                </div>
              );
            }

            const counts = {
              critical: group.items.filter((i) => i.severity === "critical").length,
              warning: group.items.filter((i) => i.severity === "warning").length,
              info: group.items.filter((i) => i.severity === "info").length,
            };

            return (
              <details
                key={group.key}
                open={counts.critical > 0}
                className="group overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 [&::-webkit-details-marker]:hidden dark:focus-visible:ring-teal-400">
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {group.label}
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    {counts.critical > 0 ? (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${severityBadgeClass("critical")}`}
                      >
                        {counts.critical} critical
                      </span>
                    ) : null}
                    {counts.warning > 0 ? (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${severityBadgeClass("warning")}`}
                      >
                        {counts.warning} warning
                      </span>
                    ) : null}
                    {counts.info > 0 ? (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${severityBadgeClass("info")}`}
                      >
                        {counts.info} info
                      </span>
                    ) : null}
                    <ChevronIcon />
                  </span>
                </summary>

                <ul className="space-y-3 border-t border-zinc-200 p-5 dark:border-zinc-800">
                  {group.items.map((issue, idx) => (
                    <li
                      key={`${issue.category}-${issue.title}-${idx}`}
                      className={`rounded-lg border p-4 ${severityCardClass(issue.severity)}`}
                    >
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${severityBadgeClass(issue.severity)}`}
                      >
                        {issue.severity}
                      </span>
                      <p className="mt-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {issue.title}
                      </p>
                      <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">
                        {issue.description}
                      </p>
                      <p className="mt-2 text-sm text-zinc-900 dark:text-zinc-100">
                        <span className="font-semibold">Fix:</span> {issue.fix}
                      </p>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </div>
      </section>

      {/* Page details (all collapsed by default) */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
          Page details
        </h2>

        <div className="space-y-3">
          {[
            { title: "Meta tags", rows: metaRows },
            { title: "Open Graph", rows: ogRows },
            { title: "Twitter card", rows: twitterRows },
          ].map((group) => (
            <details
              key={group.title}
              className="group overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 [&::-webkit-details-marker]:hidden dark:focus-visible:ring-teal-400">
                <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {group.title}
                </span>
                <ChevronIcon />
              </summary>
              <dl className="grid gap-4 border-t border-zinc-200 p-5 sm:grid-cols-2 dark:border-zinc-800">
                {group.rows.map((row) => (
                  <div key={row.label} className="min-w-0">
                    <dt className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                      {row.label}
                    </dt>
                    <dd className="mt-0.5 break-words text-sm text-zinc-900 dark:text-zinc-100">
                      {displayValue(row.value)}
                    </dd>
                  </div>
                ))}
              </dl>
            </details>
          ))}

          {/* Headings */}
          <details className="group overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 [&::-webkit-details-marker]:hidden dark:focus-visible:ring-teal-400">
              <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Headings (first 10 each)
              </span>
              <ChevronIcon />
            </summary>
            <div className="grid gap-6 border-t border-zinc-200 p-5 md:grid-cols-3 dark:border-zinc-800">
              {(["h1", "h2", "h3"] as const).map((level) => {
                const list = (headings?.[level] || []).slice(0, 10);
                return (
                  <div key={level}>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                      {level} ({headings?.[level]?.length ?? 0})
                    </h3>
                    {list.length === 0 ? (
                      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                        None found
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-1.5 text-sm text-zinc-800 dark:text-zinc-200">
                        {list.map((text, i) => (
                          <li
                            key={`${level}-${i}`}
                            className="break-words rounded bg-zinc-50 px-2.5 py-1.5 dark:bg-zinc-950"
                          >
                            {text}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </details>

          {/* Links and images */}
          <details className="group overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 [&::-webkit-details-marker]:hidden dark:focus-visible:ring-teal-400">
              <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Links and images
              </span>
              <ChevronIcon />
            </summary>
            <div className="grid gap-6 border-t border-zinc-200 p-5 sm:grid-cols-2 dark:border-zinc-800">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                  Links summary
                </h3>
                <dl className="mt-3 grid grid-cols-3 gap-4 text-center">
                  <div>
                    <dt className="text-xs text-zinc-600 dark:text-zinc-400">
                      Internal
                    </dt>
                    <dd className="mt-1 text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {links?.internal ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-zinc-600 dark:text-zinc-400">
                      External
                    </dt>
                    <dd className="mt-1 text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {links?.external ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-zinc-600 dark:text-zinc-400">
                      Total
                    </dt>
                    <dd className="mt-1 text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {links?.total ?? 0}
                    </dd>
                  </div>
                </dl>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                  Images summary
                </h3>
                <dl className="mt-3 grid grid-cols-3 gap-4 text-center">
                  <div>
                    <dt className="text-xs text-zinc-600 dark:text-zinc-400">
                      Total
                    </dt>
                    <dd className="mt-1 text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {images?.total ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-zinc-600 dark:text-zinc-400">
                      With alt
                    </dt>
                    <dd className="mt-1 text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {images?.withAlt ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-zinc-600 dark:text-zinc-400">
                      Missing alt
                    </dt>
                    <dd className="mt-1 text-xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                      {images?.withoutAlt ?? 0}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </details>

          {/* Top keywords */}
          <details className="group overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 [&::-webkit-details-marker]:hidden dark:focus-visible:ring-teal-400">
              <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Top keywords ({keywords.length})
              </span>
              <ChevronIcon />
            </summary>
            <div className="border-t border-zinc-200 p-5 dark:border-zinc-800">
              {keywords.length === 0 ? (
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  No keywords extracted.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-zinc-200 text-xs uppercase text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                      <tr>
                        <th className="py-2 pr-4">Keyword</th>
                        <th className="py-2 pr-4">Count</th>
                        <th className="py-2">Density</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {keywords.map((kw) => (
                        <tr key={kw.word}>
                          <td className="py-2 pr-4 font-medium text-zinc-900 dark:text-zinc-100">
                            {kw.word}
                          </td>
                          <td className="py-2 pr-4 tabular-nums text-zinc-700 dark:text-zinc-300">
                            {kw.count}
                          </td>
                          <td className="py-2 tabular-nums text-zinc-700 dark:text-zinc-300">
                            {kw.density.toFixed(2)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </details>
        </div>
      </section>
    </main>
  );
}
