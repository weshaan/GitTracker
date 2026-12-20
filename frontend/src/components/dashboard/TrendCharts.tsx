import type { ReactNode } from "react"
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { TrendPoint } from "@/lib/charts"

const COLORS = {
  activity: "#2563eb",
  created: "#2563eb",
  merged: "#16a34a",
  issuesCreated: "#d97706",
  issuesClosed: "#7c3aed",
  commits: "#0f766e",
  reviews: "#be123c",
}

type TrendChartsProps = {
  data: TrendPoint[]
}

function ChartCard({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="h-64">{children}</CardContent>
    </Card>
  )
}

export function TrendCharts({ data }: TrendChartsProps) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <ChartCard
        title="Daily contribution activity"
        description="Sum of snapshot total_activity across the selected students."
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={24} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Line type="monotone" dataKey="activity" name="Activity" stroke={COLORS.activity} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
      <ChartCard
        title="Pull requests created vs merged"
        description="Created counts use the open date. Merged counts use the merge date."
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={24} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Legend />
            <Line type="monotone" dataKey="prsCreated" name="Created" stroke={COLORS.created} dot={false} />
            <Line type="monotone" dataKey="prsMerged" name="Merged" stroke={COLORS.merged} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
      <ChartCard
        title="Issues created vs closed"
        description="Issues are counted separately from pull requests."
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={24} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Legend />
            <Line
              type="monotone"
              dataKey="issuesCreated"
              name="Created"
              stroke={COLORS.issuesCreated}
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="issuesClosed"
              name="Closed"
              stroke={COLORS.issuesClosed}
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
      <ChartCard title="Commit activity" description="Default-branch commits stored during synchronization.">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={24} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Line type="monotone" dataKey="commits" name="Commits" stroke={COLORS.commits} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
      <ChartCard title="Reviews given" description="Reviews submitted by enrolled students.">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={24} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Line
              type="monotone"
              dataKey="reviewsGiven"
              name="Reviews given"
              stroke={COLORS.reviews}
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  )
}
