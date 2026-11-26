"use client";

import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Divider } from "@astryxdesign/core/Divider";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Table, proportional } from "@astryxdesign/core/Table";
import type { TableColumn } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { formatDate, MEAL_LABELS } from "@/domain";
import type { MealCount } from "@/server/store/meals";
import { useAction } from "@/lib/client";
import { PageHeader, StatTile } from "./ui";

type Prop = { id: string; name: string; days: Array<{ date: string; counts: MealCount[] }> };
type Row = MealCount & { date: string; propertyId: string } & Record<string, unknown>;

function MenuCell({ row }: { row: Row }) {
  const act = useAction();
  const [v, setV] = useState(row.menu ?? "");
  return (
    <HStack gap={1} vAlign="end">
      <TextInput label={`${MEAL_LABELS[row.meal]} menu`} isLabelHidden value={v} onChange={setV} placeholder="Add the menu" width="100%" />
      {v !== (row.menu ?? "") ? (
        <Button label="Save" size="sm" clickAction={async () => void (await act("/api/staff/meals", { propertyId: row.propertyId, date: row.date, meal: row.meal, items: v }, "Menu saved"))} />
      ) : null}
    </HStack>
  );
}

export function MealsView({ properties }: { properties: Prop[] }) {
  const cols: TableColumn<Row>[] = [
    { key: "meal", header: "Meal", width: proportional(1), renderCell: (r) => MEAL_LABELS[r.meal] },
    { key: "menu", header: "Menu", width: proportional(4), renderCell: (r) => <MenuCell row={r} /> },
    { key: "res", header: "Residents", width: proportional(1), renderCell: (r) => String(r.residents) },
    { key: "out", header: "Opted out", width: proportional(1), renderCell: (r) => String(r.optOuts) },
    { key: "cook", header: "Cook for", width: proportional(1), renderCell: (r) => <Text weight="bold">{String(r.cooking)}</Text> },
    { key: "cut", header: "Opt-out closes", width: proportional(2), renderCell: (r) => <Text type="supporting">{r.cutoff}</Text> },
  ];
  return (
    <VStack gap={6}>
      <PageHeader title="Meals and kitchen headcount" description="Residents skip a meal from their resident page before the cut-off. The kitchen cooks for the count below." />
      {properties.map((p) => {
        const today = p.days[0];
        return (
          <VStack key={p.id} gap={4}>
            <Heading level={2}>{p.name}</Heading>
            <Grid columns={{ minWidth: 180, max: 3, repeat: "fit" }} gap={4}>
              {today.counts.map((c) => (
                <StatTile key={c.meal} label={`${MEAL_LABELS[c.meal]} today`} value={`Cook for ${c.cooking}`} hint={`${c.residents} residents, ${c.optOuts} skipping`} />
              ))}
            </Grid>
            {p.days.map((d) => (
              <VStack key={d.date} gap={2}>
                <Heading level={3}>{formatDate(d.date)}</Heading>
                <Table<Row> data={d.counts.map((c) => ({ ...c, date: d.date, propertyId: p.id }))} columns={cols} idKey="meal" density="compact" />
              </VStack>
            ))}
            <Divider />
          </VStack>
        );
      })}
    </VStack>
  );
}
