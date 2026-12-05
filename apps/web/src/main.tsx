import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import "./index.css";
import { ChatPage } from "./routes/chat.tsx";
import { DesignPage } from "./routes/design.tsx";
import { HomePage } from "./routes/home.tsx";
import { Layout } from "./routes/layout.tsx";
import { TripPage } from "./routes/trip.tsx";

const queryClient = new QueryClient();

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: "/", element: <HomePage /> },
      { path: "/trips/:id", element: <TripPage /> },
      { path: "/chat", element: <ChatPage /> },
      { path: "/design", element: <DesignPage /> },
    ],
  },
]);

const root = document.getElementById("root");
if (!root) throw new Error("#root not found");

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
