/**
 * Tests for Admin management views: Ambulances, Users, Emergencies.
 * Uses synthetic MSW handlers.
 */

import React from "react";
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";

import { AuthProvider } from "../auth/AuthContext";
import { setToken, clearSession } from "../auth/tokenStorage";
import { AdminAmbulances } from "../features/admin/Ambulances";
import { AdminUsers } from "../features/admin/Users";
import { AdminEmergencies } from "../features/admin/Emergencies";
import { server } from "./mocks/server";
import { SYNTHETIC_TOKEN } from "./mocks/handlers";

beforeAll(() => server.listen({ onUnhandledRequest: "bypass" }));
afterEach(() => {
  server.resetHandlers();
  clearSession();
});
afterAll(() => server.close());

function renderWithProviders(ui: React.ReactElement) {
  setToken(SYNTHETIC_TOKEN);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>{ui}</AuthProvider>
      </QueryClientProvider>
    </MemoryRouter>
  );
}

describe("Admin management pages", () => {
  it("renders ambulance fleet rows", async () => {
    server.use(
      http.get("*/api/v1/admin/ambulances", () =>
        HttpResponse.json([
          {
            id: "11111111-1111-1111-1111-111111111111",
            registration_identifier: "AMB-TEST-01",
            contact_number: "+1-555-0101",
            operational_status: "AVAILABLE",
            verification_status: "APPROVED",
            latitude: 12.9716,
            longitude: 77.5946,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ])
      )
    );

    renderWithProviders(<AdminAmbulances />);
    await waitFor(() => {
      expect(screen.getByText("AMB-TEST-01")).toBeInTheDocument();
      expect(screen.getByText("AVAILABLE")).toBeInTheDocument();
    });
  });

  it("renders user list with role and active status", async () => {
    server.use(
      http.get("*/api/v1/admin/users", () =>
        HttpResponse.json([
          {
            id: "22222222-2222-2222-2222-222222222222",
            email: "citizen@test.local",
            role: "CITIZEN",
            is_active: true,
            hospital_id: null,
            ambulance_id: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ])
      )
    );

    renderWithProviders(<AdminUsers />);
    await waitFor(() => {
      expect(screen.getByText("citizen@test.local")).toBeInTheDocument();
      expect(screen.getByText("CITIZEN")).toBeInTheDocument();
      expect(screen.getByText("ACTIVE")).toBeInTheDocument();
    });
  });

  it("renders emergency summaries", async () => {
    server.use(
      http.get("*/api/v1/admin/emergencies", () =>
        HttpResponse.json([
          {
            id: "33333333-3333-3333-3333-333333333333",
            incident_type: "CARDIAC",
            status: "CREATED",
            assigned_ambulance_id: null,
            confirmed_hospital_id: null,
            incident_latitude: 12.9716,
            incident_longitude: 77.5946,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ])
      )
    );

    renderWithProviders(<AdminEmergencies />);
    await waitFor(() => {
      expect(screen.getByText("CARDIAC")).toBeInTheDocument();
      expect(screen.getByText("33333333")).toBeInTheDocument();
    });
  });
});
