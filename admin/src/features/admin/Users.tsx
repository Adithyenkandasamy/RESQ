import React from "react";
import { AppShell } from "../../components/AppShell";
import { PageHeader } from "../../components/PageHeader";
import { BackendEndpointRequired } from "../../components/ErrorState";

/**
 * Admin Users page — backend user management endpoints are missing.
 */
export function AdminUsers() {
  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader title="Users" subtitle="User management" />
        <BackendEndpointRequired feature="User list, create, and deactivate" />
      </div>
    </AppShell>
  );
}
