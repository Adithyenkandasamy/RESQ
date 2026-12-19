import React from "react";
import { AppShell } from "../../components/AppShell";
import { PageHeader } from "../../components/PageHeader";
import { BackendEndpointRequired } from "../../components/ErrorState";

/**
 * Admin Ambulances page — backend list/create/edit endpoints are missing.
 */
export function AdminAmbulances() {
  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader title="Ambulances" subtitle="Fleet management" />
        <BackendEndpointRequired feature="Ambulance list, create, edit, and delete" />
      </div>
    </AppShell>
  );
}
