import { Navigate, Outlet } from "react-router-dom";
import { useApp } from "../context/AppContext";
import Loading from "./Loading";

export default function ProtectedRoute() {
  const { user, loading } = useApp();

  if (loading) {
    return <Loading label="Checking session..." />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
