import type { Metadata } from "next"
import { requireAdmin } from "@/lib/admin-auth"
import { pendingCount } from "@/lib/admin-data"
import { AdminHeader } from "./_components/admin-header"
import { Traffic } from "./_components/traffic"

export const dynamic = "force-dynamic"

export const metadata: Metadata = { title: "Traffic" }

export default async function TrafficPage() {
  await requireAdmin()
  return (
    <>
      <AdminHeader active="traffic" pending={await pendingCount()} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <Traffic />
      </main>
    </>
  )
}
