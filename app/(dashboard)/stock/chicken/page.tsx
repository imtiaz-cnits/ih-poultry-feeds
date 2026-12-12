"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { PageSkeleton } from "@/components/ui";

export default function StockChickenRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/chicken");
  }, [router]);
  return <PageSkeleton />;
}
