'use strict';

// Utilidades de horarios de recogida. La base guarda el horario de cada
// sucursal como JSON y aquí se convierten los días abiertos en franjas de 30
// minutos en la zona de presentación del proyecto.

const TIMEZONE = 'America/Mexico_City';
const WEEKDAY_KEYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];
const WEEKDAY_LABELS = {
  monday: 'Lun',
  tuesday: 'Mar',
  wednesday: 'Mié',
  thursday: 'Jue',
  friday: 'Vie',
  saturday: 'Sáb',
  sunday: 'Dom',
};
const STEP_MINUTES = 30;
const DAYS_AHEAD = 7;
const MAX_SLOTS = 120;

function zonedParts(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const values = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      values[part.type] = part.value;
    }
  }

  // Algunos entornos devuelven 24 para la medianoche.
  if (values.hour === '24') {
    values.hour = '00';
  }

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
  };
}

function timeZoneOffsetMs(date) {
  const parts = zonedParts(date);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );

  return asUtc - date.getTime();
}

function zonedDateTimeToUtc(year, month, day, hour, minute) {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const offset = timeZoneOffsetMs(new Date(guess));
  return new Date(guess - offset);
}

function dateKey({ year, month, day }) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function addDays(parts, offset) {
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + offset));

  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    weekday: date.getUTCDay(),
  };
}

function parseTime(value) {
  const [hour, minute] = String(value || '').split(':').map(Number);

  if (!Number.isInteger(hour) || !Number.isInteger(minute)) {
    return null;
  }

  return { hour, minute };
}

function dayLabel(parts, todayKey, tomorrowKey) {
  const key = dateKey(parts);

  if (key === todayKey) {
    return 'Hoy';
  }

  if (key === tomorrowKey) {
    return 'Mañana';
  }

  return new Intl.DateTimeFormat('es-MX', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(Date.UTC(parts.year, parts.month - 1, parts.day)));
}

function buildSlots(
  schedule,
  now = new Date(),
  { days = DAYS_AHEAD, stepMinutes = STEP_MINUTES, maxSlots = MAX_SLOTS } = {},
) {
  const scheduleObject =
    schedule && typeof schedule === 'object' ? schedule : {};
  const today = zonedParts(now);
  const todayKey = dateKey(today);
  const tomorrowKey = dateKey(addDays(today, 1));
  const minimumStart = now.getTime() + 15 * 60 * 1000;
  const slots = [];

  for (let offset = 0; offset < days && slots.length < maxSlots; offset += 1) {
    const current = addDays(today, offset);
    const config = scheduleObject[WEEKDAY_KEYS[current.weekday]];

    if (!config || !config.open || !config.close) {
      continue;
    }

    const open = parseTime(config.open);
    const close = parseTime(config.close);

    if (!open || !close) {
      continue;
    }

    const openMinutes = open.hour * 60 + open.minute;
    const closeMinutes = close.hour * 60 + close.minute;

    for (
      let minutes = openMinutes;
      minutes + stepMinutes <= closeMinutes && slots.length < maxSlots;
      minutes += stepMinutes
    ) {
      const hour = Math.floor(minutes / 60);
      const minute = minutes % 60;
      const endMinutes = minutes + stepMinutes;
      const endHour = Math.floor(endMinutes / 60);
      const endMinute = endMinutes % 60;
      const startsAt = zonedDateTimeToUtc(
        current.year,
        current.month,
        current.day,
        hour,
        minute,
      );

      if (startsAt.getTime() < minimumStart) {
        continue;
      }

      const hh = String(hour).padStart(2, '0');
      const mm = String(minute).padStart(2, '0');
      const endHH = String(endHour).padStart(2, '0');
      const endMM = String(endMinute).padStart(2, '0');

      slots.push({
        value: `${dateKey(current)}T${hh}:${mm}`,
        label: `${dayLabel(current, todayKey, tomorrowKey)} · ${hh}:${mm}–${endHH}:${endMM}`,
        startsAt,
      });
    }
  }

  return slots;
}

function parseSlot(value) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)
  ) {
    return null;
  }

  const [datePart, timePart] = value.split('T');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hour, minute] = timePart.split(':').map(Number);

  if (![year, month, day, hour, minute].every(Number.isInteger)) {
    return null;
  }

  return {
    value,
    date: zonedDateTimeToUtc(year, month, day, hour, minute),
  };
}

function scheduleSummary(schedule) {
  const days = [
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
  ];
  const configs = days.map((day) => {
    const config = schedule && schedule[day];
    return config && config.open && config.close ? config : null;
  });
  const first = configs[0];
  const weekdaysMatch =
    first &&
    configs
      .slice(0, 6)
      .every(
        (config) =>
          config &&
          config.open === first.open &&
          config.close === first.close,
      );

  if (weekdaysMatch && !configs[6]) {
    return `Lun–Sáb ${first.open}–${first.close} · Dom cerrado`;
  }

  return days
    .map((day, index) => {
      const config = configs[index];
      return `${WEEKDAY_LABELS[day]} ${
        config ? `${config.open}–${config.close}` : 'cerrado'
      }`;
    })
    .join(' · ');
}

module.exports = {
  TIMEZONE,
  buildSlots,
  parseSlot,
  scheduleSummary,
};
