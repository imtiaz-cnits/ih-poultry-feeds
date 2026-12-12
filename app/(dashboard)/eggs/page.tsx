"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { PageSkeleton } from "@/components/ui";

export default function EggProductionRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/stock/eggs");
  }, [router]);
  return <PageSkeleton />;
}
