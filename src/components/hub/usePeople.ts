"use client";

import { useEffect, useState } from "react";
import { api, cached } from "@/lib/api-client";
import { buildPeople, type Enrollment, type Person } from "@/lib/people";
import { useHub } from "./HubContext";

/** Everyone (website applications + hub accounts), one entry per person. Staff only. */
export function usePeople(): { people: Person[] | null; configured: boolean } {
  const { isStaff, profiles, live } = useHub();
  type Res = { configured: boolean; enrollments: Enrollment[] };
  const [enrollments, setEnrollments] = useState<Enrollment[] | null>(() => cached<Res>("/api/website/enrollments")?.enrollments ?? null);
  const [configured, setConfigured] = useState(() => cached<Res>("/api/website/enrollments")?.configured ?? true);

  useEffect(() => {
    if (!isStaff) return;
    api<{ configured: boolean; enrollments: Enrollment[] }>("/api/website/enrollments")
      .then((r) => {
        setConfigured(r.configured);
        setEnrollments(r.enrollments);
      })
      .catch(() => setEnrollments([]));
  }, [isStaff, live.users]);

  const people = enrollments && profiles.length ? buildPeople(enrollments, profiles) : null;
  return { people, configured };
}
