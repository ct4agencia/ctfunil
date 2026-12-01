"use client";

import { useState } from "react";
import { CalendarDays, ChevronDown } from "lucide-react";
import {
  DateRangePicker, DateRangePickerCalendar, DateRangePickerClear, DateRangePickerContent,
  DateRangePickerFooter, DateRangePickerGrid, DateRangePickerHeader, DateRangePickerPreset,
  DateRangePickerPresets, DateRangePickerSelection, DateRangePickerTrigger,
  type DateRange as CalendarRange,
} from "@/components/referencias/beui/motion/date-range-picker";

export type DateRange = { from: string; to: string };

export function calendarSeriesDays(rows: { day: string }[], capturedAt: string, timeZone: string) {
  if (!rows.length) return [];
  const captureDay = new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short" }).format(new Date(capturedAt));
  return Array.from(new Set([...rows.map(row => row.day), captureDay])).sort();
}

export function analyticsDateKey(label: string, referenceDay: string) {
  const match = /^(\d{2})\/(\d{2})$/.exec(label);
  if (!match) return "";
  const year = Number(referenceDay.slice(0, 4));
  const monthDay = `${match[2]}-${match[1]}`;
  return `${monthDay > referenceDay.slice(5) ? year - 1 : year}-${monthDay}`;
}

export function calendarPresetStart(min: string, max: string, days: number) {
  const start = new Date(`${max}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - days + 1);
  const key = start.toISOString().slice(0, 10);
  return key < min ? min : key;
}

const labels = {
    "label": "Escolher um período",
    "placeholder": "Selecionar datas",
    "triggerLabel": "{label}: {summary}",
    "selectEnd": "Selecionar fim",
    "startDate": "Data inicial",
    "endDate": "Data final",
    "selectDate": "Selecionar data",
    "chooseMonth": "Escolher mês",
    "chooseYear": "Escolher ano",
    "previousMonth": "Mês anterior",
    "nextMonth": "Próximo mês",
    "previousYear": "Ano anterior",
    "nextYear": "Próximo ano",
    "previousYears": "Anos anteriores",
    "nextYears": "Próximos anos",
    "monthChoices": "Escolher um mês em {year}",
    "yearChoices": "Escolher um ano de {start} a {end}",
    "help": "Use as setas para navegar pelas datas, Home e End para a semana, Page Up e Page Down para os meses, Shift com Page Up ou Page Down para os anos. Enter ou Espaço seleciona uma data. Use os botões de mês e ano para ir direto a eles. Nas opções de mês ou ano, use as setas para mover e Esc para voltar.",
    "daySelected": "{count} dia selecionado",
    "daysSelected": "{count} dias selecionados",
    "chooseStartDate": "Escolher uma data inicial",
    "chooseEndDate": "Escolher uma data final",
    "clear": "Limpar",
    "clearLabel": "Limpar período",
    "startSelected": "Data inicial {date}. Escolha uma data final.",
    "rangeUnavailable": "Este período inclui datas indisponíveis. Escolha outra data final.",
    "rangeSelected": "{from} a {to} selecionado.",
    "cleared": "Período limpo.",
    "presetSelected": "{name} selecionado."
  };

const formatDate = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const format = (day: string) => formatDate.format(new Date(`${day}T00:00:00Z`));

export default function WorkspaceDateRange({
  days, value, onChange, label, placeholder, allowEarlierDates = false,
}: {
  days: string[];
  label?: string;
  placeholder?: string;
  allowEarlierDates?: boolean;
  value: DateRange;
  onChange: (range: DateRange) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<CalendarRange | null>(null);
  const min = days[0], max = days.at(-1);
  if (!min || !max) return null;

  const from = value.from && (allowEarlierDates || value.from >= min) && value.from <= max ? value.from : min;
  const to = value.to && value.to >= from && value.to <= max ? value.to : max;
  const week = calendarPresetStart(allowEarlierDates ? "" : min, max, 7);
  const threeDays = calendarPresetStart(allowEarlierDates ? "" : min, max, 3);
  const hasPlaceholder = Boolean(placeholder && !value.from && !value.to);
  const rangeText = hasPlaceholder ? placeholder : `${format(from)} até ${format(to)}`;
  const summary = label && !hasPlaceholder ? `${label} · ${rangeText}` : rangeText;

  function apply(range: CalendarRange | null) {
    setDraft(range);
    onChange(range ? { from: range.from, to: range.to ?? range.from } : { from: "", to: "" });
  }

  return <DateRangePicker
    locale="pt-BR" labels={labels} label={label || "Período"} showSummary={false}
    open={open} onOpenChange={next => { if (next) setDraft({ from, to }); setOpen(next); }}
    value={open ? draft : { from, to }} onValueChange={apply}
    min={allowEarlierDates ? undefined : min} max={max} closeOnSelect>
    <DateRangePickerTrigger aria-label={summary} className="min-h-9 font-normal max-md:min-h-11">
      <CalendarDays size={16} aria-hidden="true" className="shrink-0 text-ct-dim" />
      <span className="flex min-w-0 items-baseline gap-1 text-left leading-tight max-sm:flex-col max-sm:gap-0.5">
        {label && !hasPlaceholder && <span>{label}<span className="max-sm:hidden"> ·</span></span>}
        <span className="tabular-nums max-sm:text-xs">{rangeText}</span>
      </span>
      <ChevronDown size={14} aria-hidden="true" className={`shrink-0 text-ct-dim ${open ? "rotate-180" : ""}`} />
    </DateRangePickerTrigger>
    <DateRangePickerContent shadow className="ct-workspace border-ct-line bg-ct-surface! max-md:w-[calc(100vw-1.5rem)]">
      <DateRangePickerCalendar className="w-full rounded-none border-0 bg-transparent">
        <DateRangePickerHeader className="max-md:[&_button]:min-h-11 max-md:[&_button]:min-w-11" />
        <DateRangePickerGrid className="max-md:[&_td]:h-11 max-md:[&_td>button]:h-11 max-md:[&_td>button]:max-w-11" />
        <DateRangePickerFooter>
          <div className="flex items-center justify-between gap-2">
            <DateRangePickerSelection />
            <DateRangePickerClear className="max-md:min-h-11 max-md:px-3" />
          </div>
          <DateRangePickerPresets>
            <DateRangePickerPreset value={{ from: week, to: max }} label="Até 7 dias" className="max-md:min-h-11" />
            {threeDays !== week && <DateRangePickerPreset value={{ from: threeDays, to: max }} label="Últimos 3 dias" className="max-md:min-h-11" />}
          </DateRangePickerPresets>
        </DateRangePickerFooter>
      </DateRangePickerCalendar>
    </DateRangePickerContent>
  </DateRangePicker>;
}
