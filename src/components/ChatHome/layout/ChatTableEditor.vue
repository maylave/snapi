<script setup lang="ts">
import type { ChatTable } from "@/types/chatWorkspace";

const { table, disabled = false } = defineProps<{ table: ChatTable; disabled?: boolean }>();

function addColumn() {
  table.columns.push(`Колонка ${table.columns.length + 1}`);
  for (const row of table.rows) row.push("");
}

function removeColumn(index: number) {
  if (table.columns.length === 1) return;
  table.columns.splice(index, 1);
  for (const row of table.rows) row.splice(index, 1);
}
</script>

<template>
  <fieldset :disabled="disabled" class="min-w-0 space-y-3 disabled:opacity-60">
    <div class="overflow-x-auto rounded-xl border border-(--menu-border)">
      <table class="w-full border-collapse text-sm">
        <thead class="bg-(--menu-hover)">
          <tr>
            <th v-for="(_, columnIndex) in table.columns" :key="columnIndex" class="border-r border-(--menu-border) p-2">
              <div class="flex items-center gap-1">
                <input v-model="table.columns[columnIndex]" :aria-label="`Название колонки ${columnIndex + 1}`" class="min-w-32 flex-1 rounded bg-transparent px-2 py-1 focus-visible:outline-accent" />
                <button v-if="table.columns.length > 1" type="button" class="rounded px-2 py-1 hover:bg-(--menu-hover)" :aria-label="`Удалить колонку ${columnIndex + 1}`" @click="removeColumn(columnIndex)">×</button>
              </div>
            </th>
            <th scope="col" class="px-2"><span class="sr-only">Действия</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, rowIndex) in table.rows" :key="rowIndex" class="border-t border-(--menu-border)">
            <td v-for="(_, columnIndex) in table.columns" :key="columnIndex" class="border-r border-(--menu-border) p-1">
              <input v-model="row[columnIndex]" :aria-label="`Строка ${rowIndex + 1}, колонка ${columnIndex + 1}`" class="w-full min-w-32 rounded bg-transparent px-2 py-1 focus-visible:outline-accent" />
            </td>
            <td class="px-2">
              <button type="button" class="rounded px-2 py-1 hover:bg-(--menu-hover)" :aria-label="`Удалить строку ${rowIndex + 1}`" @click="table.rows.splice(rowIndex, 1)">×</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="flex flex-wrap gap-2">
      <button type="button" class="rounded-lg bg-(--menu-hover) px-3 py-1.5 text-sm hover:brightness-125" @click="table.rows.push(table.columns.map(() => ''))">Добавить строку</button>
      <button type="button" class="rounded-lg bg-(--menu-hover) px-3 py-1.5 text-sm hover:brightness-125" @click="addColumn">Добавить колонку</button>
    </div>
  </fieldset>
</template>
