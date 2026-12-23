import { Toaster } from "react-hot-toast";
import { Navigate, Route, Routes } from "react-router-dom";
import Loading from "./components/Loading";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import { useApp } from "./context/AppContext";
import Analyze from "./pages/Analyze";
import Dashboard from "./pages/Dashboard";
import History from "./pages/History";
import Home from "./pages/Home";
import Login from "./pages/Login";
import RankTrackerDetail from "./pages/RankTrackerDetail";
import RankTrackerList from "./pages/RankTrackerList";
import Report from "./pages/Report";

function GuestRoute({ mode }: { mode: "login" | "register" }) {
  const { user, loading } = useApp();

  if (loading) {
    return <Loading label="Checking session..." />;
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Login mode={mode} />;
}

export default function App() {
  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <Toaster
        position="top-right"
        toastOptions={{
          className:
            "!bg-white !text-zinc-900 !border !border-zinc-200 dark:!bg-zinc-900 dark:!text-zinc-100 dark:!border-zinc-800",
        }}
      />
      <Navbar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<GuestRoute mode="login" />} />
        <Route path="/register" element={<GuestRoute mode="register" />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/analyze" element={<Analyze />} />
          <Route path="/report/:id" element={<Report />} />
          <Route path="/history" element={<History />} />
          <Route path="/rank-tracker" element={<RankTrackerList />} />
          <Route path="/rank-tracker/:id" element={<RankTrackerDetail />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}
