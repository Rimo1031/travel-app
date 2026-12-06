import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider, useParams } from "react-router";
import "./index.css";
import { OfflineScreen, UpdatePrompt, useOnline } from "./pwa.tsx";
import { DesignPage } from "./routes/design.tsx";
import { EditTripPage } from "./routes/edit-trip.tsx";
import { FamilyPage } from "./routes/family.tsx";
import { HomePage } from "./routes/home.tsx";
import { Layout } from "./routes/layout.tsx";
import { InvitePage, LoginPage } from "./routes/login.tsx";
import { NewTripPage } from "./routes/new-trip.tsx";
import { TripPage } from "./routes/trip-page.tsx";
import { TripsPage } from "./routes/trips.tsx";

const queryClient = new QueryClient();

function InviteRoute() {
  const { code = "" } = useParams();
  return <InvitePage code={code} />;
}

const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  { path: "/invite/:code", element: <InviteRoute /> },
  {
    element: <Layout />,
    children: [
      { path: "/", element: <HomePage /> },
      { path: "/trips", element: <TripsPage /> },
      { path: "/trips/new", element: <NewTripPage /> },
      { path: "/trips/:tripId", element: <TripPage /> },
      { path: "/trips/:tripId/day/:day", element: <TripPage /> },
      { path: "/trips/:tripId/expenses", element: <TripPage view="expenses" /> },
      { path: "/trips/:tripId/expenses/day/:day", element: <TripPage view="expenses" /> },
      { path: "/trips/:tripId/expenses/all", element: <TripPage view="expenses" summary /> },
      { path: "/trips/:tripId/expenses/prep", element: <TripPage view="expenses" prep /> },
      { path: "/trips/:tripId/packing", element: <TripPage view="packing" /> },
      { path: "/trips/:tripId/packing/out", element: <TripPage view="packing" packingLeg="out" /> },
      {
        path: "/trips/:tripId/packing/return",
        element: <TripPage view="packing" packingLeg="return" />,
      },
      { path: "/trips/:tripId/edit", element: <EditTripPage /> },
      { path: "/design", element: <DesignPage /> },
      { path: "/family", element: <FamilyPage /> },
    ],
  },
]);

function App() {
  const online = useOnline();
  return (
    <>
      {online ? <RouterProvider router={router} /> : <OfflineScreen />}
      <UpdatePrompt />
    </>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("#root not found");

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
