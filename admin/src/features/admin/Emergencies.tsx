import React from "react";
import { AppShell } from "../../components/AppShell";
import { PageHeader } from "../../components/PageHeader";
import { SkeletonCard } from "../../components/Skeleton";

/**
 * Admin Emergencies page placeholder — implemented in Step 4.
 */
export function AdminEmergencies() {
  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader title="Emergencies" subtitle="All emergency incidents" />
        <SkeletonCard />
      </div>
    </AppShell>
  );
}
