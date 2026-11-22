"use client";

import { Card, CardContent } from "@/components/ui/card";
import type { AnalyticsKpiItem } from "@/types/analytics";

interface AnalyticsKpiRowProps {
  kpis: AnalyticsKpiItem[];
}

export function AnalyticsKpiRow({ kpis }: AnalyticsKpiRowProps) {
  return (
    <section aria-label="Key academic metrics">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <Card
            key={kpi.id}
            className="border-(--earist-border-gray) bg-white shadow-2xs"
          >
            <CardContent className="space-y-1 p-4">
              <p className="text-xs font-semibold text-(--earist-body-text)">
                {kpi.label}
              </p>
              <p className="text-2xl font-bold text-(--earist-primary)">
                {kpi.value}
              </p>
              <p className="text-xs text-(--earist-body-text)">
                {kpi.sublabel}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
